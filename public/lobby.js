let currentRoomCode = null//
let isHost = false//
let inRoom = false//

document.addEventListener('DOMContentLoaded', () => {
  setupRoomListeners()
})

function setupRoomListeners() {
  socket.on("roomCreated", (data) => {//
    currentRoomCode = data.roomCode
    isHost = data.isHost
    inRoom = true
    showRoomLobby()
  })
  
  socket.on("roomJoined", (data) => {//
    currentRoomCode = data.roomCode
    isHost = data.isHost
    inRoom = true
    showRoomLobby()
  });
  
  socket.on("roomUpdate", (data) => {//
    updatePlayerList(data.players, data.host)
    
    const startBtn = document.getElementById("startButton")
    if (startBtn) {
      startBtn.style.display = isHost ? "block" : "none"
    }
  })
  
  socket.on("roomError", (message) => {
    showError(message);
  });
  
  socket.on("leftRoom", () => {
    currentRoomCode = null
    isHost = false
    inRoom = false
    showMainMenu()
  })
  
  socket.on("newHost", (hostId) => {
    isHost = (socket.id === hostId)
    const startBtn = document.getElementById("startButton")
    if (startBtn) {
      startBtn.style.display = isHost ? "block": "none"
    }
  })
  
  socket.on("matchStarted", () => {
    hideLobbyScreen()
  })
}

function showMainMenu() {//
  document.getElementById("mainMenu").style.display = "block"
  document.getElementById("joinRoomScreen").style.display = "none"
  document.getElementById("roomLobby").style.display = "none"
}

function showCreateRoom() {//
  const playerUsername = document.getElementById("playerUsernameInput").value.trim() || "Player"
  socket.emit("createRoom", playerUsername)
}

function showJoinRoom() {//
  document.getElementById("mainMenu").style.display = "none"
  document.getElementById("joinRoomScreen").style.display = "block"
}

function joinRoom() {//
  const roomCode = document.getElementById("roomCodeInput").value.trim().toUpperCase()
  const playerUsername = document.getElementById("playerUsernameInput").value.trim() || "Player"
  if (roomCode.length !== 6) {
    showError("Room code must be 6 characters!")
    return
  }
  
  socket.emit("joinRoom", { roomCode, playerUsername })
}

function showRoomLobby() {//
  document.getElementById("mainMenu").style.display = "none"
  document.getElementById("joinRoomScreen").style.display = "none"
  document.getElementById("roomLobby").style.display = "block"
  document.getElementById("roomCodeDisplay").textContent = currentRoomCode
}

function updatePlayerList(players, hostId) {//
  const playerList = document.getElementById("playerList")
  playerList.innerHTML = ""
  
  players.forEach(player => {
    const playerDiv = document.createElement("div");
    playerDiv.style.cssText = `
      background: ${player.id === hostId ? "rgba(0, 255, 136, 0.2)" : "rgba(255, 255, 255, 0.05)"};
      border: 2px solid ${player.id === hostId ? "#00ff88" : "#333"};
      border-radius: 8px;
      padding: 12px;
      margin-bottom: 10px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    `
    
    playerDiv.innerHTML = `
      <span style="color: white; font-size: 0.7rem;">${player.playerUsername}</span>
      ${player.id === hostId ? '<span style="color: #00ff88; font-size: 0.6rem;">HOST</span>' : ""}
    `
    
    playerList.appendChild(playerDiv)
  })
}

function startGame() {
  if (!isHost) {
    showError('Only the host can start the game!');
    return;
  }
  socket.emit('startMatch');
}

function leaveRoom() {//
  socket.emit("leaveRoom")
}

function showError(message) {
  const errorDiv = document.getElementById('errorMessage');
  errorDiv.textContent = message;
  errorDiv.style.display = 'block';
  
  setTimeout(() => {
    errorDiv.style.display = 'none';
  }, 3000);
}

function hideLobbyScreen() {
  const lobbyScreen = document.getElementById('lobbyScreen');
  if (lobbyScreen) {
    lobbyScreen.style.display = 'none';
  }
  
  const canvas = document.querySelector('canvas');
  if (canvas) {
    canvas.style.pointerEvents = 'auto';
  }
}

// Show lobby again after match ends
socket.on('MatchOver', (data) => {
  setTimeout(() => {
    const lobbyScreen = document.getElementById('lobbyScreen');
    if (lobbyScreen && inRoom) {
      lobbyScreen.style.display = 'flex';
    }
  }, 10000);
});