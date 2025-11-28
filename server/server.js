const express = require("express");
const http = require("http");
const socketIo = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = socketIo(server);

app.use(express.static("public"));

const players = {};
const bullets = [];
const rooms = {} 
let team1players = []
let team2players = []
let bulletIdCounter = 0;
let buyPhase = false
let time
let fightPhase = false

let matchInProgress = false
let roundNumber = 0
let team1RoundWins = 0
let team2RoundWins = 0
const ROUNDS_TO_WIN = 3

let buyPhaseInterval = null
let fightPhaseInterval = null

io.on("connection", (socket) => {

  io.emit("weaponInfo", {
    weaponsInfo: weapons
  })
  console.log("User connected:", socket.id);

  players[socket.id] = {
    id: socket.id,
    x: null,
    y: null,
    team: null,
    width: 32,
    mouseX: 0,
    mouseY: 0,
    inventory: [],
    currentWeapon: null,
    health: 100,
    spawn: null,
    coins: 1000,
    reserveAmmo: {
      AR: 180,
      Shotgun: 36,
      SMG: 210,
      Sniper: 20,
    },
    alive: false,
    purchasedWeapons: [],
    roomCode: null,
    playerUsername: null,
    
    isReloading: false,
  }

  socket.on("createRoom", (playerUsername) => {
      if (players[socket.id].roomCode) {
        socket.emit("roomError", "Already in a room")
        return
      }

    let roomCode = generateRoomCode()

    while (rooms[roomCode]) {
      roomCode = generateRoomCode()
    }

    rooms[roomCode] = {
    players: {},
    host: socket.id,
    matchInProgress: false,
    buyPhaseInterval: null,
    fightPhaseInterval: null,
    bullets: [],
  }

  players[socket.id].roomCode = roomCode
  players[socket.id].playerUsername = playerUsername || "player" 
  rooms[roomCode].players[socket.id] = players[socket.id]

  socket.join(roomCode)

  socket.emit("roomCreated", {
    roomCode: roomCode,
    isHost: true
  })

  io.to(roomCode).emit("roomUpdate", {
    players: Object.values(rooms[roomCode].players).map(p => ({
      id: p.id,
      playerUsername: p.playerUsername
    })),
    host: rooms[roomCode].host
  })
  })

  socket.on("joinRoom", (data) => {
    const { roomCode, playerUsername } = data;

    if (players[socket.id].roomCode) {
      socket.emit("roomError", "You're already in a room!")
      return
    }

    if (!rooms[roomCode]) {
      socket.emit("roomError", "Room not found!")
      return
    }

    if (rooms[roomCode].matchInProgress) {
      socket.emit("roomError", "Match already in progress!")
      return
    }

    players[socket.id].roomCode = roomCode;
    players[socket.id].playerUsername = playerUsername || "Player"
    rooms[roomCode].players[socket.id] = players[socket.id]

    socket.join(roomCode)

    socket.emit("roomJoined", {
      roomCode: roomCode,
      isHost: rooms[roomCode].host === socket.id
    })

    io.to(roomCode).emit("roomUpdate", {
      players: Object.values(rooms[roomCode].players).map(p => ({
        id: p.id,
        playerUsername: p.playerUsername
      })),
      host: rooms[roomCode].host
    })

  })

  socket.on("leaveRoom", () => {
    const roomCode = players[socket.id].roomCode;

    socket.emit("leftRoom");

    if (!roomCode || !rooms[roomCode]) return;

    delete rooms[roomCode].players[socket.id];
    players[socket.id].roomCode = null;
    socket.leave(roomCode);

    if (rooms[roomCode].host === socket.id) {
      const remainingPlayers = Object.keys(rooms[roomCode].players);
      if (remainingPlayers.length > 0) {
        rooms[roomCode].host = remainingPlayers[0];
        io.to(roomCode).emit("newHost", rooms[roomCode].host);
      } else {
        if (rooms[roomCode].buyPhaseInterval) clearInterval(rooms[roomCode].buyPhaseInterval);
        if (rooms[roomCode].fightPhaseInterval) clearInterval(rooms[roomCode].fightPhaseInterval);
        delete rooms[roomCode];
        return;
      }
    }

    io.to(roomCode).emit("roomUpdate", {
      players: Object.values(rooms[roomCode].players).map(p => ({
        id: p.id,
        nickname: p.nickname
      })),
      host: rooms[roomCode].host
    });

  });


  io.emit("matchState", {
    team1Score: team1RoundWins,
    team2Score: team2RoundWins,
    roundNumber: roundNumber
  })

  socket.on("UpdatePlayerCoins", (newCoins) => {
    if (players[socket.id]) {
      players[socket.id].coins = newCoins
      socket.emit("playerUpdated", players[socket.id])
    }
  })



  socket.on("addItem", (item) => {
    const player = players[socket.id]
    if (!player) return

    const weaponData = weapons[item]
    if (!weaponData) return

    if (player.coins < weaponData.price) {
      socket.emit("purchaseError", "Not enough coins!")
      return
    }

    const isWeapon = weaponData.damage !== undefined && weaponData.fireRate !== undefined
    
    if (isWeapon) {
      const currentWeapons = player.inventory.filter(i => 
        i.damage !== undefined && i.fireRate !== undefined
      )

      if (currentWeapons.length >= 3) {
        socket.emit("purchaseError", "Maximum 3 weapons allowed!")
        return
      }

      if (player.purchasedWeapons.includes(item)) {
        socket.emit("purchaseError", "Already purchased this weapon!")
        return
      }
    }

    const currentCount = player.inventory.filter(i => i.name === weaponData.name).length
    if (currentCount >= weaponData.maxStackSize) {
      socket.emit("purchaseError", "Maximum stack size reached!")
      return
    }

    player.inventory.push({...weaponData})
    
    if (isWeapon) {
      player.purchasedWeapons.push(item)
    }

    player.coins -= weaponData.price
    
    socket.emit("playerUpdated", player)
    socket.emit("purchaseSuccess", item)
  })

  socket.on("startMatch", () => {
    const roomCode = players[socket.id].roomCode;
    if (!roomCode || !rooms[roomCode]) {
      socket.emit("roomError", "You're not in a room!");
      return;
    }

    if (rooms[roomCode].host !== socket.id) {
      socket.emit("roomError", "Only the host can start the match!");
      return;
    }

    if (Object.keys(rooms[roomCode].players).length < 2) {
      socket.emit("roomError", "Need at least 2 players to start!");
      return;
    }

    if (!rooms[roomCode].matchInProgress) {
      startMatch(roomCode);
    }
  })

  socket.on("weaponSlotPressed", (key) => {
    const player = players[socket.id]
    if (!player) return

    const slotIndex = key - 1
    if (!player.inventory[slotIndex]) { 
      return
    } else {
      player.currentWeapon = player.inventory[slotIndex]
      console.log(player.inventory[slotIndex].name, "has been changed to the current weapon")
    }
  })

  socket.on("reload", () => {
  let player = players[socket.id]
  if (!player || !player.currentWeapon) return
  
  
  if (player.isReloading) return
  
  const weaponType = player.currentWeapon.type
  const reserve = player.reserveAmmo[weaponType]
  const needed = player.currentWeapon.magazineSize - player.currentWeapon.ammoInMag

  if (needed <= 0) return 

  player.isReloading = true

  setTimeout(() => {

    const ammoToLoad = Math.min(needed, reserve)
    player.currentWeapon.ammoInMag += ammoToLoad
    player.reserveAmmo[weaponType] -= ammoToLoad
    player.isReloading = false

    io.to(player.id).emit("updateAmmo", {
      ammoInMag: player.currentWeapon.ammoInMag,
      reserveAmmo: player.reserveAmmo[weaponType],
      type: weaponType,
    })
  }, player.currentWeapon.reloadSpeed)
})

  socket.on("move", (input) => {
    const player = players[socket.id];
    if (!player || !player.alive) return;

    const roomCode = player.roomCode;
    if (!roomCode || !rooms[roomCode]) return;

    if (!rooms[roomCode].fightPhase) return;

    const speed = 3;

    if (input.mouseX !== undefined && input.mouseY !== undefined) {
      player.mouseX = input.mouseX;
      player.mouseY = input.mouseY;
    }

    let newX = player.x;
    let newY = player.y;

    if (input.up) newY -= speed;
    if (input.down) newY += speed;
    if (input.left) newX -= speed;
    if (input.right) newX += speed;

    const buffer = (player.width / 2) - 1;

    if (
      !isBlocked(newX, newY) &&
      !isBlocked(newX - buffer, newY) &&
      !isBlocked(newX + buffer, newY) &&
      !isBlocked(newX, newY - buffer) &&
      !isBlocked(newX, newY + buffer)
    ) {
      player.x = newX;
      player.y = newY;
    }
  });

  socket.on("disconnect", () => {
    console.log("User disconnected:", socket.id);
    
    const roomCode = players[socket.id]?.roomCode;
    if (roomCode && rooms[roomCode]) {
      delete rooms[roomCode].players[socket.id];
      
      if (rooms[roomCode].host === socket.id) {
        const remainingPlayers = Object.keys(rooms[roomCode].players);
        if (remainingPlayers.length > 0) {
          rooms[roomCode].host = remainingPlayers[0];
          io.to(roomCode).emit("newHost", rooms[roomCode].host);
        } else {
          if (rooms[roomCode].buyPhaseInterval) clearInterval(rooms[roomCode].buyPhaseInterval);
          if (rooms[roomCode].fightPhaseInterval) clearInterval(rooms[roomCode].fightPhaseInterval);
          delete rooms[roomCode];
          console.log(`Room ${roomCode} deleted (empty)`);
        }
      }
      
      if (rooms[roomCode]) {
        io.to(roomCode).emit("roomUpdate", {
          players: Object.values(rooms[roomCode].players).map(p => ({
            id: p.id,
            nickname: p.nickname
          })),
          host: rooms[roomCode].host
        });
      }
    }
    
    delete players[socket.id];
  });

  socket.on("shoot", (data) => {
  const player = players[socket.id]
  if (!player || !player.alive) return

  const roomCode = player.roomCode
  if (!rooms[roomCode].fightPhase) return
  if (!player.currentWeapon) return

  if (player.currentWeapon.ammoInMag > 0) {
    
    const bullet = {
      id: bulletIdCounter++,
      x: player.x,
      y: player.y,
      targetX: data.targetX,
      targetY: data.targetY,
      playerId: socket.id,
      speed: 15,
      width: player.currentWeapon.bulletWidth,
      roomCode: roomCode
    }

    const dx = bullet.targetX - bullet.x
    const dy = bullet.targetY - bullet.y
    const dist = Math.hypot(dx, dy)
    bullet.vx = (dx / dist) * bullet.speed
    bullet.vy = (dy / dist) * bullet.speed

    bullet.angle = Math.atan2(dy, dx)
    rooms[roomCode].bullets.push(bullet)

    player.currentWeapon.ammoInMag--
  }
})
})

setInterval(() => {
  for (const roomCode in rooms) {
    const room = rooms[roomCode]
    
    for (let i = room.bullets.length - 1; i >= 0; i--) {
      const bullet = room.bullets[i]
      bullet.x += bullet.vx
      bullet.y += bullet.vy

      let bulletRemoved = false

      if (isBlocked(bullet.x, bullet.y) || bullet.x < 0 || bullet.x > 46 * 32 || bullet.y < 0 || bullet.y > 36 * 32) {
        room.bullets.splice(i, 1)
        bulletRemoved = true
      }
      
      if (!bulletRemoved) {
        for (const playerId in room.players) {
          const player = room.players[playerId];
          
          if (!player.alive) continue;
          if (bullet.playerId === playerId) continue;
          
          const distanceToBullet = Math.sqrt(
            (bullet.x - player.x) * (bullet.x - player.x) + 
            (bullet.y - player.y) * (bullet.y - player.y)
          );
          
          if (distanceToBullet < bullet.width) {
            const shooter = room.players[bullet.playerId];
            if (shooter && shooter.currentWeapon) {
              player.health -= shooter.currentWeapon.damage;

              if (player.health <= 0) {
                player.alive = false;
                player.health = 0
                checkIfRoundWon(roomCode);
                io.to(roomCode).emit("PlayerKilled", {
                  team1players: room.team1players,
                  team2players: room.team2players
                })
              }
            }
            
            room.bullets.splice(i, 1);
            bulletRemoved = true;
            break;
          }
        }
      }
    }

    io.to(roomCode).emit("state", { 
      players: room.players,
      bullets: room.bullets,
      
    });
  }
}, 1000 / 60)

const PORT = 3000
server.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`)
})

const tileSize = 32

const collisionMap = [
  [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,0,0,0,1,1,1,1,1,1,1,0,0,0,0,0,0,0,0,0],
  [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,0,0,0,0,1,1,1,1,1,0,0,0,0,0,1,1,0,0,0,0,0,0,0,0],
  [0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,0,0,0,0,0,0,0,0],
  [0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,0,0,0,0,0,0,0,0],
  [0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,0,0,0,0,0,0,0,1,1,1,1,1,1,1,1,1,1,1,1,1,0,0,1,0,0,0,0,0,0,0,0],
  [0,0,0,0,0,0,0,0,0,0,1,1,0,0,0,0,0,0,0,0,1,1,1,0,0,0,0,0,0,0,0,0,0,1,1,0,0,1,1,0,0,0,0,0,0,0],
  [0,0,0,0,0,0,0,0,0,0,1,0,0,0,0,0,0,0,0,0,1,0,0,0,0,1,1,1,1,1,1,1,1,1,0,0,0,0,1,1,1,0,0,0,0,0],
  [0,0,0,0,0,0,0,0,0,0,1,0,0,0,1,1,0,0,1,1,1,0,0,0,0,1,0,0,0,0,0,1,1,0,0,0,0,0,0,0,1,0,0,0,0,0],
  [0,0,0,0,0,0,0,0,0,0,1,0,0,1,1,1,0,0,1,1,1,1,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,0,0,0,0,0],
  [0,0,0,0,0,0,0,0,0,0,1,0,0,1,1,1,0,0,0,0,0,0,0,0,1,1,0,0,0,0,0,0,0,0,0,1,1,0,0,0,1,0,0,0,0,0],
  [0,0,0,0,0,0,0,0,0,0,1,0,0,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,0,0,1,1,0,0,0,1,0,0,0,0,0],
  [0,0,0,0,0,0,0,0,0,0,1,0,0,1,1,0,0,0,1,1,0,0,0,0,0,0,0,0,0,0,0,1,1,0,0,1,1,0,0,0,1,0,0,0,0,0],
  [0,0,0,0,0,1,1,1,1,1,1,0,0,0,0,0,0,1,1,1,1,1,1,1,1,1,1,0,0,1,1,1,1,0,0,0,0,0,0,0,1,1,1,1,1,1],
  [0,0,0,0,0,1,0,0,0,0,0,0,0,0,0,0,0,1,0,0,0,0,1,1,1,1,1,0,0,1,0,0,1,0,0,0,0,0,0,0,0,0,0,0,0,1],
  [0,0,0,0,0,1,0,0,0,0,0,0,0,0,0,0,0,1,0,0,0,0,1,0,0,0,0,0,0,1,0,0,1,1,1,1,1,0,0,0,0,0,0,0,0,1],
  [0,0,0,0,0,1,0,0,0,0,0,0,0,0,0,0,0,1,0,0,0,0,1,0,0,0,0,0,0,1,0,0,0,0,1,1,1,0,0,0,0,0,0,0,0,1],
  [1,1,1,1,1,1,0,0,0,1,1,1,0,0,0,0,0,1,1,1,1,1,1,0,0,1,1,1,1,1,0,1,1,1,1,0,0,0,0,0,0,0,0,0,0,1],
  [1,0,0,0,0,0,0,0,0,1,0,1,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
  [1,0,0,0,0,0,0,0,0,1,0,1,1,1,0,0,0,0,0,0,0,0,0,0,0,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
  [1,0,0,0,0,0,0,0,0,1,0,0,0,1,0,0,0,0,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
  [1,0,0,0,0,0,0,0,0,1,0,0,0,1,0,0,0,0,1,1,0,0,0,0,0,0,0,0,0,1,1,1,0,0,0,0,0,0,0,0,1,1,1,1,1,1],
  [1,0,0,0,0,0,0,0,0,1,1,1,0,1,0,0,1,1,1,1,1,0,0,1,1,1,1,1,1,1,0,1,1,0,0,1,1,1,0,0,1,0,0,0,0,0],
  [1,0,0,0,0,0,0,0,0,0,0,1,0,1,0,0,1,0,0,0,1,0,0,1,0,0,0,0,0,0,0,0,1,0,0,1,0,1,0,0,1,0,0,0,0,0],
  [1,0,0,0,0,0,0,0,0,0,0,1,1,1,0,0,1,0,0,0,1,0,0,1,0,0,0,0,0,0,0,0,1,0,0,1,0,1,0,0,1,0,0,0,0,0],
  [1,1,1,1,1,1,0,0,0,0,0,0,0,0,0,0,1,0,0,0,1,0,0,1,0,0,0,0,0,0,0,0,1,0,0,1,0,1,0,0,1,0,0,0,0,0],
  [0,0,0,0,0,1,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,0,0,1,0,0,0,0,0,0,0,0,1,0,0,1,1,1,0,0,1,0,0,0,0,0],
  [0,0,0,0,0,1,0,0,0,0,0,0,0,0,0,0,1,1,0,0,0,0,0,1,0,0,0,0,0,0,1,1,1,0,0,0,0,0,0,0,1,0,0,0,0,0],
  [0,0,0,0,0,1,1,1,1,1,1,0,0,0,0,1,1,1,0,0,0,0,0,1,0,0,0,0,0,0,1,0,0,0,0,0,0,0,0,0,1,0,0,0,0,0],
  [0,0,0,0,0,0,0,0,0,0,1,0,0,0,0,1,1,1,0,0,0,1,1,1,0,0,0,0,0,0,1,0,0,0,0,0,0,0,1,1,1,0,0,0,0,0],
  [0,0,0,0,0,0,0,0,0,0,1,0,0,0,0,0,1,1,0,0,0,1,1,1,1,0,0,0,0,0,1,0,0,0,0,0,1,1,1,0,0,0,0,0,0,0],
  [0,0,0,0,0,0,0,0,0,0,1,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,1,0,0,0,0,0,1,0,0,0,0,0,0,0,0,0],
  [0,0,0,0,0,0,0,0,0,0,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,0,0,0,0,0,0,0,0,0],
  [0,0,0,0,0,0,0,0,0,0,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,0,0,0,0,0,0,0,0,0],
  [0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,0,0,0,0,0,0,0,0,0],
  [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,0,0,0,0,1,1,0,0,0,0,0,0,0,0,0],
  [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,0,0,0,0,0,0,0,0,0,0],
]

function isBlocked(x, y) {
  const col = Math.floor(x / tileSize)
  const row = Math.floor(y / tileSize)

  if (row < 0 || col < 0 || row >= collisionMap.length || col >= collisionMap[0].length) {
    return true
  }

  return collisionMap[row][col] === 1
}

const weapons = {
  "SCAR": {
    name: "SCAR",
    damage: 10,
    fireRate: 200,
    bulletSpeed: 20,
    reloadSpeed: 2500,
    range: 400,
    automatic: false,
    magazineSize: 25,
    ammoInMag: 25,
    bulletWidth: 10,
    price: 600,
    image: "images/SCAR.png",
    maxStackSize: 1,
    type: "AR",
  },
  "MiniShark": { 
    name: "MiniShark", 
    price: 450,
    damage: 8,
    fireRate: 100,
    magazineSize: 35,
    ammoInMag: 35,
    reloadSpeed: 2000,
    bulletWidth: 10,
    image: "images/MiniShark.png",
    maxStackSize: 1,
    type: "SMG",
  },
  "Stinger": { 
    name: "Stinger", 
    price: 400,
    damage: 5,
    fireRate: 150,
    magazineSize: 25,
    reloadSpeed: 2000,
    ammoInMag: 25,
    bulletWidth: 10,
    image: "images/Stinger.png",
    maxStackSize: 1,
    type: "SMG",
  },
  "SPR": { 
    name: "SPR", 
    price: 700,
    damage: 80,
    fireRate: 1000,
    magazineSize: 1,
    ammoInMag: 1,
    reloadSpeed: 2000,
    bulletWidth: 15,
    image: "images/SPR.png",
    maxStackSize: 1,
    type: "Sniper",
  },
  "Huntsman": { 
    name: "Huntsman", 
    price: 600,
    damage: 60,
    fireRate: 1500,
    magazineSize: 3,
    ammoInMag: 3,
    reloadSpeed: 2000,
    bulletWidth: 15,
    image: "images/Huntsman.png",
    maxStackSize: 1,
    type: "Sniper",
  },
  "Sweeper": { 
    name: "Sweeper", 
    price: 450,
    damage: 40,
    fireRate: 1000,
    magazineSize: 5,
    ammoInMag: 5,
    reloadSpeed: 2000,
    bulletWidth: 10,
    image: "images/Sweeper.png",
    maxStackSize: 1,
    type: "Shotgun",
  },
  "Howler": { 
    name: "Howler", 
    price: 350,
    damage: 25,
    fireRate: 800,
    magazineSize: 12,
    ammoInMag: 12,
    reloadSpeed: 2000,
    bulletWidth: 10,
    image: "images/Howler.png",
    maxStackSize: 1,
    type: "Shotgun",
  },
  "MedKit": {
    name: "MedKit",
    price: 100,
    image: "images/MedKit.png",
    maxStackSize: 3,
    reload: 3,
  },
  "Shield": {
    name: "Shield",
    price: 100,
    image: "images/Shield.png",
    maxStackSize: 3,
    reload: 3,
  },
  "Ammo": {
    name: "Ammo",
    price: 50,
    image: "images/Ammo.png",
    maxStackSize: 3,
  },
  "Grenade": {
    name: "Grenade",
    price: 100,
    image: "images/Grenade.png",
    maxStackSize: 3,
    reload: 3,
  },
  "Flare": {
    name: "Flare",
    price: 100,
    image: "images/Flare.png",
    maxStackSize: 3,
    reload: 3,
  },
  "RCBOMB": {
    name: "RCBOMB",
    price: 100,
    image: "images/RCBOMB.png",
    maxStackSize: 2,
    reload: 1,
  },
  "Sight": {
    name: "Sight",
    price: 100,
    image:  "images/sight.png",
    maxStackSize: 1,
    reload: 1,
  },
  "Tracker": {
    name: "Tracker",
    price: 100,
    image: "images/Tracker.png",
    maxStackSize: 1,
    reload: 1,
  },
  "Marksman": {
    name: "Marksman",
    price: 100,
    image: "images/Marksman.png",
    maxStackSize: 1,
    reload: 1,
  },
  "Damage": {
    name: "Damage",
    price: 100,
    image: "images/Damage.png",
    maxStackSize: 1,
    reload: 3,
  },
  "Speed": {
    name: "Speed",
    price: 100,
    image: "images/Speed.png",
    maxStackSize: 1,
    reload: 1,
  },
  "Health": {
    name: "Health",
    price: 100,
    image: "images/Health.png",
    maxStackSize: 1,
    reload: 3,
  },
}

function startMatch(roomCode) {
  const room = rooms[roomCode];
  if (!room) return;
  
  room.matchInProgress = true;
  room.roundNumber = 0;
  room.team1RoundWins = 0;
  room.team2RoundWins = 0;
  
  io.to(roomCode).emit("matchStarted");
  startNextRound(roomCode);
}

function startNextRound(roomCode) {
  const room = rooms[roomCode];
  if (!room) return;
  
  room.roundNumber++;
  console.log(`Starting Round ${room.roundNumber} in room ${roomCode}`);
  
  room.bullets.length = 0;
  
  dividePlayers(roomCode);
  setSpawnLocations(roomCode);
  resetPlayersForNewRound(roomCode);
  
  io.to(roomCode).emit("roundStarted", {
    roundNumber: room.roundNumber,
    team1Score: room.team1RoundWins,
    team2Score: room.team2RoundWins
  });
  
  setTimeout(() => {
    startBuyPhase(roomCode);
  }, 2000);
}

function dividePlayers(roomCode) {
  const room = rooms[roomCode];
  if (!room) return;
  
  room.team1players = [];
  room.team2players = [];
  
  const playerIds = Object.keys(room.players);
  
  for (let i = 0; i < playerIds.length; i++) {
    if (i % 2 == 0) {
      room.players[playerIds[i]].team = "team1";
      room.players[playerIds[i]].alive = true;
      room.team1players.push(room.players[playerIds[i]]);
    } else {
      room.players[playerIds[i]].team = "team2";
      room.players[playerIds[i]].alive = true;
      room.team2players.push(room.players[playerIds[i]]);
    }
  }

    io.to(roomCode).emit("TeamInfo", {
    team1: room.team1players,
    team2: room.team2players
  });
}

function setSpawnLocations(roomCode) {
  const room = rooms[roomCode];
  if (!room) return;
  
  const team1SpawnLocations = [[2.5,18.5],[2.5,20.5], [2.5,22.5]];
  const team2SpawnLocations = [[43.5,14.5],[43.5, 16.5], [43.5,18.5]];
  
  const playerIds = Object.keys(room.players);
  let team1Counter = 0;
  let team2Counter = 0;

  for (let i = 0; i < playerIds.length; i++) {
    if(room.players[playerIds[i]].team == "team1") {
      room.players[playerIds[i]].spawn = tileToPixelCoordinates(team1SpawnLocations[team1Counter]);
      room.players[playerIds[i]].x = room.players[playerIds[i]].spawn[0];
      room.players[playerIds[i]].y = room.players[playerIds[i]].spawn[1];
      team1Counter++;
    } else if (room.players[playerIds[i]].team == "team2") {
      room.players[playerIds[i]].spawn = tileToPixelCoordinates(team2SpawnLocations[team2Counter]);
      room.players[playerIds[i]].x = room.players[playerIds[i]].spawn[0];
      room.players[playerIds[i]].y = room.players[playerIds[i]].spawn[1];
      team2Counter++;
    }
  }
}

function tileToPixelCoordinates(tileCoordinates) {
  newX = tileCoordinates[0] * 32
  newY = tileCoordinates[1] * 32
  return ([newX, newY])
}

function resetPlayersForNewRound(roomCode) {
  const room = rooms[roomCode];
  if (!room) return;
  
  Object.values(room.players).forEach(player => {
    player.inventory = []
    player.currentWeapon = null
    player.health = 100
    player.alive = true
    player.coins = 1000 + (250 * room.roundNumber)
    player.purchasedWeapons = []
    player.reserveAmmo = {
      AR: 180,
      Shotgun: 36,
      SMG: 210,
      Sniper: 20,
    }
    player.lastShotTime = 0 // Reset fire rate cooldown
    player.isReloading = false
  })
}

function startBuyPhase(roomCode) {
  const room = rooms[roomCode];
  if (!room) return;
  
  console.log(`Buy phase started in room ${roomCode}`);
  room.buyPhase = true;
  room.fightPhase = false;
  
  if (room.buyPhaseInterval) {
    clearInterval(room.buyPhaseInterval);
  }
  
  io.to(roomCode).emit("buyPhaseStarted");
  let time = 15;

  room.buyPhaseInterval = setInterval(() => {
    if (time >= 0) {
      io.to(roomCode).emit("buyCountdown", time);
    } else {
      console.log(`Buy phase over in room ${roomCode}`);
      clearInterval(room.buyPhaseInterval);
      room.buyPhaseInterval = null;
      room.buyPhase = false;
      io.to(roomCode).emit("buyPhaseOver");
      startFightPhase(roomCode);
    }
    time--;
  }, 1000);
}

function startFightPhase(roomCode) {
  const room = rooms[roomCode];
  if (!room) return;
  
  console.log(`Fight phase started in room ${roomCode}`);
  room.fightPhase = true;
  
  if (room.fightPhaseInterval) {
    clearInterval(room.fightPhaseInterval);
  }
  
  io.to(roomCode).emit("FightPhaseStarted");
  let time = 120;

  room.fightPhaseInterval = setInterval(() => {
    if (time >= 0) {   
      io.to(roomCode).emit("FightCountdown", time);
    } else {
      clearInterval(room.fightPhaseInterval)
      room.fightPhaseInterval = null
      room.fightPhase = false
      
      const team1Alive = room.team1players.filter(p => p.alive).length;
      const team2Alive = room.team2players.filter(p => p.alive).length;
      
      let winner = null;
      if (team1Alive > team2Alive) winner = "team1"
      else if (team2Alive > team1Alive) winner = "team2"
      else winner = "draw"
      
      endRound(roomCode, winner);
    }
    time--;
  }, 1000);
}

function checkIfRoundWon(roomCode) {
  const room = rooms[roomCode];
  if (!room || !room.fightPhase) return;
  
  const team1Alive = room.team1players.filter(p => p.alive).length;
  const team2Alive = room.team2players.filter(p => p.alive).length;
  
  let winningTeam = null;
  
  if (team1Alive === 0 && team2Alive > 0) {
    winningTeam = "team2";
  } else if (team2Alive === 0 && team1Alive > 0) {
    winningTeam = "team1";
  }
  
  if (winningTeam) {
    console.log(`Round won by ${winningTeam} in room ${roomCode}`);
    
    if (room.fightPhaseInterval) {
      clearInterval(room.fightPhaseInterval);
      room.fightPhaseInterval = null;
    }
    
    room.fightPhase = false;
    endRound(roomCode, winningTeam);
  }
}

function endRound(roomCode, winner) {
  const room = rooms[roomCode];
  if (!room) return;
  
  if (winner === "team1") {
    room.team1RoundWins++;
  } else if (winner === "team2") {
    room.team2RoundWins++;
  }
  
  console.log(`Round ${room.roundNumber} ended in room ${roomCode}. Winner: ${winner}`);
  
  io.to(roomCode).emit("RoundOver", {
    winner: winner,
    roundNumber: room.roundNumber,
    team1Score: room.team1RoundWins,
    team2Score: room.team2RoundWins,
    team1Players: room.team1players.map(p => ({ id: p.id, alive: p.alive, nickname: p.nickname })),
    team2Players: room.team2players.map(p => ({ id: p.id, alive: p.alive, nickname: p.nickname }))
  });
  
  if (room.team1RoundWins >= ROUNDS_TO_WIN) {
    setTimeout(() => endMatch(roomCode, "team1"), 5000);
  } else if (room.team2RoundWins >= ROUNDS_TO_WIN) {
    setTimeout(() => endMatch(roomCode, "team2"), 5000);
  } else {
    setTimeout(() => startNextRound(roomCode), 5000);
  }
}

function endMatch(roomCode, winner) {
  const room = rooms[roomCode];
  if (!room) return;
  
  room.matchInProgress = false;
  console.log(`Match ended in room ${roomCode}! Winner: ${winner}`);
  
  if (room.buyPhaseInterval) {
    clearInterval(room.buyPhaseInterval);
    room.buyPhaseInterval = null;
  }
  if (room.fightPhaseInterval) {
    clearInterval(room.fightPhaseInterval);
    room.fightPhaseInterval = null;
  }
  
  io.to(roomCode).emit("MatchOver", {
    winner: winner,
    team1Score: room.team1RoundWins,
    team2Score: room.team2RoundWins,
    totalRounds: room.roundNumber
  });
  
  room.team1RoundWins = 0;
  room.team2RoundWins = 0;
  room.roundNumber = 0;
  room.buyPhase = false;
  room.fightPhase = false;
}

function generateRoomCode() {
  const chars = "ABCDEFGHIJKLMNPQRSTUVWXYZ123456789"
  let code = ""
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length))
  }
  return code
}