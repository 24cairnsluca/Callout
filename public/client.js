let players = {}
let player
let visiblePoints = []
let flashlight
let cameraX = 0
let cameraY = 0
let tileSize = 32
let mapWidth = 46
let mapHeight = 36
let mapImage, mapDark
let worldMouseX
let worldMouseY
let mouseHeld
let weaponsInfo
let bullets = []
let MatchInSession = false


let currentRound = 0
let team1Score = 0
let team2Score = 0
let team1players = []
let team2players = []



window.socket = io()

const zoom = 2.5

function preload() {
  mapImage = loadImage("images/map.png", img => {
    img.loadPixels()
    img.pixelDensity(1)
  })
  playerImage1 = loadImage("images/player1image.png")
  playerImage2 = loadImage("images/player2image.png")
  bulletImage = loadImage("images/Bullet.png")
  crosshair = loadImage("images/Crosshair.png")

  

  Team1Poses = {
  Howler: loadImage("images/Howler-T1-Player.png"),
  Huntsman: loadImage("images/Huntsman-T1-Player.png"),
  MiniShark: loadImage("images/MiniShark-T1-Player.png"),
  SCAR: loadImage("images/SCAR-T1-Player.png"),
  SPR: loadImage("images/SPR-T1-Player.png"),
  Stinger: loadImage("images/Stinger-T1-Player.png"),
  Sweeper: loadImage("images/Sweeper-T1-Player.png"),
  }

  Team2Poses = {
  Howler: loadImage("images/Howler-T2-Player.png"),
  Huntsman: loadImage("images/Huntsman-T2-Player.png"),
  MiniShark: loadImage("images/MiniShark-T2-Player.png"),
  SCAR: loadImage("images/SCAR-T2-Player.png"),
  SPR: loadImage("images/SPR-T2-Player.png"),
  Stinger: loadImage("images/Stinger-T2-Player.png"),
  Sweeper: loadImage("images/Sweeper-T2-Player.png"),
  }
}

function setup() {
  createCanvas(windowWidth, windowHeight)
  noSmooth()
  
  mapDark = createGraphics(mapWidth * tileSize, mapHeight * tileSize)
  mapDark.noSmooth()

  flashlight = createGraphics(width, height)

  socket.on("state", (data) => {
    players = data.players
    bullets = data.bullets
    updateInventoryDisplay()

  })

  socket.on("weaponInfo", (weapons) => {
    weaponsInfo = weapons.weaponsInfo
    updateInventoryDisplay()
  })

  setupRoundSystemListeners()
  createMatchUI()
}

function setupRoundSystemListeners() {
  socket.on("PlayerKilled", (data) => {
    team1players = data.team1players
    team2players = data.team2players
    updateScoreBoard()
  })

  socket.on("matchState", (data) => {
    team1Score = data.team1Score
    team2Score = data.team2Score
    currentRound = data.roundNumber
  })

  socket.on("matchStarted", () => {
    showMessage("Match Starting!", 2000)
    MatchInSession = true
    noCursor()
  })

  socket.on("roundStarted", (data) => {
    currentRound = data.roundNumber
    team1Score = data.team1Score
    team2Score = data.team2Score
    
    showMessage(`Round ${currentRound}`, 2000)
    ScoreboardVisible()
    updateScoreBoard()
  })

  socket.on("buyPhaseStarted", () => {
    console.log("Buy phase started!")
    showMessage("BUY PHASE - Press TAB", 1500)
  })

  socket.on("buyCountdown", (time) => {
    updateBuyTimer(time)
  })

  socket.on("buyPhaseOver", () => {
    const buyMenu = document.querySelector("#entirebuyMenu")
    if (buyMenu) buyMenu.style.display = "none"
    showMessage("Fight!", 1500)
  })

  socket.on("FightPhaseStarted", () => {
    console.log("Fight Phase Started")
    showMessage("FIGHT!", 1500)
  })

  socket.on("FightCountdown", (time) => {
    updateFightTimer(time)
  })

  socket.on("TeamInfo", (data) => {
    team1players = data.team1
    team2players = data.team2
    console.log("Teams:", team1players, team2players)
    updateScoreBoard()
  })

  socket.on("RoundOver", (data) => {
    console.log("Round Over:", data)
    team1Score = data.team1Score
    team2Score = data.team2Score
    ScoreboardHidden()
    showRoundResults(data)
    updateScoreBoard()

  })

  socket.on("MatchOver", (data) => {
    console.log("Match Over:", data)
    MatchInSession = false
    cursor()
    showMatchResults(data)
    scoreboard.style.display = "none"
  })

  socket.on("updateAmmo", (data) => {
    const player = players[socket.id]
    if (!player || !player.currentWeapon) return

    if (player.currentWeapon.type === data.type) {
      player.currentWeapon.ammoInMag = data.ammoInMag
      player.reserveAmmo[data.type] = data.reserveAmmo
    }

    updateInventoryDisplay()
  })
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight)
  flashlight = createGraphics(width, height)
}

function draw() {
  background(0)
  player = players[socket.id]
  if (!player) return

  cameraX = player.x - width / (2 * zoom)
  cameraY = player.y - height / (2 * zoom)

  push()
  scale(zoom)
  translate(-cameraX, -cameraY)

  image(mapImage, 0, 0, mapWidth * tileSize, mapHeight * tileSize)

  for (const id in players) {
    const p = players[id]
    
    push()
    translate(p.x, p.y)
    rotate(DirectionAngle(p.x, p.y, p.mouseX, p.mouseY))
    imageMode(CENTER)
    
    if (!p.alive) {
      tint(255, 100)
    }
    
    if (p.team == "team1") {

      if (p.currentWeapon) {
        image(Team1Poses[p.currentWeapon.name], 0, 0)
      } else {
        image(playerImage1, 0, 0)
      }

      
    } 

    if (p.team == "team2") {
      if (p.currentWeapon) {
        image(Team2Poses[p.currentWeapon.name], 0, 0)
      } else {
        image(playerImage2, 0, 0)
      }
    }
    
    if (!p.alive) {
      noTint()
    }
    pop()
  }

  if (bullets && bullets.length > 0 && player.currentWeapon) {
    for (const bullet of bullets) {
      push()
      translate(bullet.x, bullet.y)
      rotate(bullet.angle + (PI/2))
      imageMode(CENTER)
      image(bulletImage, 0, 0)
      pop()
    }
  }

  pop()

  castRays(player.x, player.y)
  drawCutoutFromMap(player.x, player.y)
  
  push()
  scale(zoom)
  translate(-cameraX, -cameraY)
  image(mapDark, 0, 0)
  pop()

  if (mouseHeld && player.alive) {
    shoot()
  }
  
  if (MatchInSession) {
  image(crosshair, mouseX - crosshair.width / 2, mouseY - crosshair.height / 2)
  }

  sendInput()
}

function sendInput() {
  getWorldMouse()

  const input = {
    up: keyIsDown(87),
    down: keyIsDown(83),
    left: keyIsDown(65),
    right: keyIsDown(68),
    mouseX: worldMouseX,
    mouseY: worldMouseY,
  }
  socket.emit("move", input)
}

function castRays(playerX, playerY) {
  visiblePoints = []
  const rayCount = 360
  const fov = 370
  const maxDistance = 200
  const stepSize = 0.1

  const zoom = 2.5
  const worldMouseX = mouseX / zoom + cameraX
  const worldMouseY = mouseY / zoom + cameraY

  const dx = worldMouseX - playerX
  const dy = worldMouseY - playerY
  const playerAngle = atan2(dy, dx)
  const startAngle = playerAngle

  for (let i = 0; i < rayCount; i++) {
    let rayAngle = startAngle + (i / rayCount) * radians(fov)
    let rayDx = cos(rayAngle)
    let rayDy = sin(rayAngle)

    let hitX = playerX + rayDx * maxDistance
    let hitY = playerY + rayDy * maxDistance

    for (let d = 0; d < maxDistance; d += stepSize) {
      let testX = playerX + rayDx * d
      let testY = playerY + rayDy * d
      if (isBlocked(testX, testY)) {
        hitX = testX - rayDx * stepSize
        hitY = testY - rayDy * stepSize
        break
      }
    }
    visiblePoints.push({ x: hitX, y: hitY })
  }
}

function drawCutoutFromMap(playerX, playerY) {
  if (!visiblePoints || visiblePoints.length === 0) return

  mapDark.clear()
  mapDark.image(mapImage, 0, 0, mapDark.width, mapDark.height)

  mapDark.noStroke()
  mapDark.fill(0, 220)
  mapDark.rect(0, 0, mapDark.width, mapDark.height)

  mapDark.erase()
  mapDark.beginShape()
  mapDark.vertex(playerX, playerY)
  for (let pt of visiblePoints) {
    mapDark.vertex(pt.x, pt.y)
  }
  mapDark.endShape(CLOSE)
  mapDark.noErase()
}

function isBlocked(x, y) {
  const col = Math.floor(x / tileSize)
  const row = Math.floor(y / tileSize)
  if (row < 0 || col < 0 || row >= collisionMap.length || col >= collisionMap[0].length) return true
  return collisionMap[row][col] === 1
}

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

function DirectionAngle(playerX, playerY, mouseX, mouseY) {
  let dx = mouseX - playerX
  let dy = mouseY - playerY
  return atan2(dy, dx) + HALF_PI
}

function mouseReleased() {
  mouseHeld = false
  return
}

function mousePressed() {
  mouseHeld = true
  return
}
//bullet
//reload check ---
//balance weapon damage, reload speed, fire rate, size, ammo, mag size, 
//diagonal movement needs to be fixed
//hud dissapears if buy menu is left open
//wasd locked
//make it so cant highlight text as iot opens up a web page check ---
// player names check ---
// make it clearer which team won,
// character cone update vision check ---
// player holding weapon - possibly check ---
// have a circle around the player instead of a cone, check ---
// 

let lastShotTime = 0

function shoot() {
  let player = players[socket.id]
  if (!player || !player.currentWeapon) return
  const currentTime = Date.now()
  if (currentTime - lastShotTime < player.currentWeapon.fireRate) {
    return
  }
  lastShotTime = currentTime
  
  getWorldMouse()
  socket.emit("shoot", {
    targetX: worldMouseX,
    targetY: worldMouseY
  })
}

function getWorldMouse() {
  worldMouseX = mouseX / zoom + cameraX
  worldMouseY = mouseY / zoom + cameraY
}

function addItem(item) {
  socket.emit("addItem", (item))
}

function weaponSlotPressed(key) {
  socket.emit("weaponSlotPressed", key)
}

function keyPressed() {
  const lobby = document.getElementById('lobbyScreen');
  if (lobby && lobby.style.display !== 'none') return;

  console.log(key, "key pressed")
  
  if (key >= '1' && key <= '9') {
    weaponSlotPressed(key)
    return
  }

  if(keyCode == 82) {
    reload()
    return
  }

  return false
}

function reload() {
  socket.emit("reload")
}



function createMatchUI() {
  //createTimerDisplay()//
  createMessageDiv()//
  createRoundResultsDiv()//
  createMatchResultsDiv()//
}




function createTimerDisplay() {
  const timerDiv = document.createElement("div")
  timerDiv.id = "timerDisplay"
  timerDiv.style.cssText = `
    position: fixed;
    top: 60px;
    left: 50%;
    transform: translateX(-50%);
    background: rgba(0, 0, 0, 0.7);
    padding: 8px 16px;
    border-radius: 8px;
    z-index: 100;
    font-family: Arial, sans-serif;
    color: white;
    font-size: 20px;
    font-weight: bold;
  `
  document.body.appendChild(timerDiv)
}

function updateBuyTimer(time) {
  const timerDisplay = document.getElementById("timerDisplay")
  if (timerDisplay) {
    timerDisplay.textContent = `Buy Phase: ${time}s`
    timerDisplay.style.color = "#FFA500"
  }
}

function updateFightTimer(time) {
  const timerDisplay = document.getElementById("timerDisplay")
  if (timerDisplay) {
    const minutes = Math.floor(time / 60)
    const seconds = time % 60
    timerDisplay.textContent = `${minutes}:${seconds.toString().padStart(2, '0')}`
    timerDisplay.style.color = time <= 10 ? "#FF0000" : "#00FF00"
  }
}

function createMessageDiv() {
  const div = document.createElement("div")
  div.id = "centerMessage"
  div.style.cssText = `
    position: fixed;
    top: 30%;
    left: 50%;
    transform: translateX(-50%);
    font-size: 64px;
    font-weight: bold;
    color: white;
    text-shadow: 3px 3px 6px black;
    z-index: 1000;
    display: none;
    font-family: Arial, sans-serif;
    text-align: center;
  `
  document.body.appendChild(div)
}

function showMessage(message, duration) {
  const msgDiv = document.getElementById("centerMessage")
  if (msgDiv) {
    msgDiv.textContent = message
    msgDiv.style.display = "block"
    
    setTimeout(() => {
      msgDiv.style.display = "none"
    }, duration)
  }
}

function createRoundResultsDiv() {
  const div = document.createElement("div")
  div.id = "roundResults"
  div.style.cssText = `
    position: fixed;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background: rgba(0, 0, 0, 0.95);
    display: none;
    justify-content: center;
    align-items: center;
    z-index: 2000;
    color: white;
    text-align: center;
    font-family: Arial, sans-serif;
  `
  document.body.appendChild(div)
}

function showRoundResults(data) {
  const resultsDiv = document.getElementById("roundResults")
  if (!resultsDiv) return
  
  const winnerText = data.winner === "draw" ? "DRAW!" : 
                     data.winner === "team1" ? "TEAM 1 WINS ROUND!" : "TEAM 2 WINS ROUND!"
  
  const winnerColor = data.winner === "team1" ? "#4CAF50" : 
                      data.winner === "team2" ? "#2196F3" : "#FFA500"
  
  resultsDiv.innerHTML = `
    <div style="max-width: 800px; padding: 40px;">
      <h1 style="font-size: 72px; margin: 20px 0; color: ${winnerColor};">${winnerText}</h1>
      <h2 style="font-size: 36px; margin: 20px 0; color: #ccc;">Round ${data.roundNumber} Complete</h2>
      
      <div style="display: flex; justify-content: center; gap: 100px; margin: 40px 0;">
        <div>
          <h3 style="font-size: 28px; color: #4CAF50;">Team 1</h3>
          <p style="font-size: 64px; font-weight: bold; margin: 10px 0;">${data.team1Score}</p>
        </div>
        <div style="font-size: 48px; color: #666;">-</div>
        <div>
          <h3 style="font-size: 28px; color: #2196F3;">Team 2</h3>
          <p style="font-size: 64px; font-weight: bold; margin: 10px 0;">${data.team2Score}</p>
        </div>
      </div>
      
      <div style="display: flex; gap: 60px; justify-content: center; margin-top: 40px;">
        <div>
          <h4 style="font-size: 24px; color: #4CAF50; margin-bottom: 15px;">Team 1 Players</h4>
          ${data.team1Players.map(p => `
            <div style="padding: 8px; margin: 5px 0; background: rgba(76, 175, 80, 0.2); border-radius: 5px; ${!p.alive ? 'opacity: 0.5;' : ''}">
              ${p.id.substring(0, 8)} ${p.alive ? '✓ ALIVE' : '✗ ELIMINATED'}
            </div>
          `).join('')}
        </div>
        <div>
          <h4 style="font-size: 24px; color: #2196F3; margin-bottom: 15px;">Team 2 Players</h4>
          ${data.team2Players.map(p => `
            <div style="padding: 8px; margin: 5px 0; background: rgba(33, 150, 243, 0.2); border-radius: 5px; ${!p.alive ? 'opacity: 0.5;' : ''}">
              ${p.id.substring(0, 8)} ${p.alive ? '✓ ALIVE' : '✗ ELIMINATED'}
            </div>
          `).join('')}
        </div>
      </div>
      
      <p style="font-size: 24px; margin-top: 40px; color: #FFA500;">Next round starting soon...</p>
    </div>
  `
  
  resultsDiv.style.display = "flex"
  
  setTimeout(() => {
    resultsDiv.style.display = "none"
  }, 4500)
}

function createMatchResultsDiv() {
  const div = document.createElement("div")
  div.id = "matchResults"
  div.style.cssText = `
    position: fixed;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background: rgba(0, 0, 0, 0.98);
    display: none;
    justify-content: center;
    align-items: center;
    z-index: 3000;
    color: white;
    text-align: center;
    font-family: Arial, sans-serif;
  `
  document.body.appendChild(div)
}

function showMatchResults(data) {
  const resultsDiv = document.getElementById("matchResults")
  if (!resultsDiv) return
  
  const winnerText = data.winner === "team1" ? "TEAM 1 WINS THE MATCH!" : "TEAM 2 WINS THE MATCH!"
  const winnerColor = data.winner === "team1" ? "#4CAF50" : "#2196F3"
  
  resultsDiv.innerHTML = `
    <div style="max-width: 900px; padding: 60px;">
      <h1 style="font-size: 80px; margin: 30px 0; color: ${winnerColor}; text-shadow: 4px 4px 8px black;">
        ${winnerText}
      </h1>
      
      <div style="display: flex; justify-content: center; gap: 80px; margin: 60px 0; align-items: center;">
        <div>
          <h2 style="font-size: 36px; color: #4CAF50; margin-bottom: 20px;">Team 1</h2>
          <p style="font-size: 96px; font-weight: bold; margin: 0;">${data.team1Score}</p>
        </div>
        <div style="font-size: 72px; color: #666;">-</div>
        <div>
          <h2 style="font-size: 36px; color: #2196F3; margin-bottom: 20px;">Team 2</h2>
          <p style="font-size: 96px; font-weight: bold; margin: 0;">${data.team2Score}</p>
        </div>
      </div>
      
      <p style="font-size: 28px; margin: 30px 0; color: #ccc;">
        Total Rounds Played: ${data.totalRounds}
      </p>
      
      <button onclick="startNewMatch()" style="
        margin-top: 40px;
        padding: 20px 50px;
        font-size: 28px;
        background:  #383737ff);
        color: white;
        border: none;
        border-radius: 12px;
        cursor: pointer;
        font-weight: bold;
        box-shadow: 0 8px 16px rgba(0,0,0,0.3);
        transition: transform 0.2s;
      " onmouseover="this.style.transform='scale(1.05)'" onmouseout="this.style.transform='scale(1)'">
        Start New Match
      </button>
    </div>
  `
  
  resultsDiv.style.display = "flex"
}

function startNewMatch() {
  socket.emit("startMatch")
  const matchResults = document.getElementById("matchResults")
  if (matchResults) matchResults.style.display = "none"
}







