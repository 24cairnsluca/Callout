
socket.on("FightPhaseStarted", () => {
  console.log("Fight phase started - add sound effects or animations here")
})

socket.on("FightCountdown", (time) => {
})


function updateInventoryDisplay() {
  if (!players[socket.id]) return

  const player = players[socket.id]
  const currentWeapon = player.currentWeapon

  const weaponIcon = document.getElementById("currentWeaponIcon")
  const ammoInMag = document.querySelector(".ammoInMag")
  const ammoReserve = document.querySelector(".ammoReserve")
  const ammoDisplay = document.querySelector(".ammoDisplay")

  if (currentWeapon) {
    weaponIcon.src = currentWeapon.image
    weaponIcon.style.display = "block"
    ammoInMag.textContent = currentWeapon.ammoInMag
    ammoReserve.textContent = "/ " + player.reserveAmmo[player.currentWeapon.type]

    if (currentWeapon.ammoInMag <= currentWeapon.magazineSize * 0.25) {
      ammoDisplay.classList.add('low')
    } else {
      ammoDisplay.classList.remove('low')
    }
  } else {
    weaponIcon.src = ""
    weaponIcon.style.display = "none"
    ammoInMag.textContent = "--"
    ammoReserve.textContent = "/ --"
    ammoDisplay.classList.remove("low")
  }

  

  const inventory = player.inventory
  const weapons = inventory.filter(item => item.damage !== undefined && item.fireRate !== undefined)
  const inventoryWeapons = document.querySelectorAll(".inventoryWeapon")
  
  inventoryWeapons.forEach((slot, index) => {
    const weapon = weapons[index]
    const img = slot.querySelector(".invWeaponIcon img")

    if (!weapon) {
      img.src = ""
      img.style.display = "none"
      slot.classList.add("empty")
      slot.classList.remove("equipped")
      return
    }

    img.src = weapon.image
    img.style.display = "block"
    slot.classList.remove("empty")
    slot.classList.remove("equipped")

    if (currentWeapon && currentWeapon.name === weapon.name) {
      slot.classList.add("equipped")
    }
  })

  const HealthBar = document.querySelector(".healthBar")
  const HealthNumber = document.querySelector(".healthBarNumber")

  if (HealthBar && HealthNumber) {
    HealthBar.style.width = `${player.health}%`
    HealthNumber.textContent = `${Math.max(0, Math.floor(player.health))}HP`

    if (player.health > 60) {
      HealthBar.style.background = "linear-gradient(90deg, #4CAF50 0%, #66BB6A 100%)"
    } else if (player.health > 30) {
      HealthBar.style.background = "linear-gradient(90deg, #FFA726 0%, #FFB74D 100%)"
    } else {
      HealthBar.style.background = "linear-gradient(90deg, #EF5350 0%, #E57373 100%)"
    }
  }



  const consumableTypes = ["MedKit", "Shield", "Grenade", "Flare"]
  
  consumableTypes.forEach(consumableType => {
    const count = inventory.filter(item => item.name === consumableType).length
    const equipItem = document.querySelector(`.equipmentItem[data-item="${consumableType}"]`)
    
    if (equipItem) {
      const countDiv = equipItem.querySelector(".equipCount")
      const img = equipItem.querySelector(".equipIcon img")
      
      countDiv.textContent = count
      
      if (weaponsInfo && weaponsInfo[consumableType] && weaponsInfo[consumableType].image) {
        img.src = weaponsInfo[consumableType].image
      }
      
      if (count === 0) {
        equipItem.classList.add("empty")
      } else {
        equipItem.classList.remove("empty")
      }
    }
  })


}



function updateScoreBoard() {
  const RoundNumberDisplay = document.querySelector(".RoundNumber")
  RoundNumberDisplay.textContent = `${currentRound}`


  updateScoreDisplay("Team2", team2Score)
  updateScoreDisplay("Team1", team1Score)
  
  updatePlayerDisplay("Team1", team1players)
  updatePlayerDisplay("Team2", team2players)
}

function updateScoreDisplay(team, score) {
  const boxes = document.querySelectorAll(`.${team}Score`)
  const orderedBoxes = Array.from(boxes).reverse()
  
  orderedBoxes.forEach((box, index) => {
    box.classList.toggle("Point", index < score)
  })
}

function updatePlayerDisplay(team, players) {
  const PlayerContainer = document.querySelector(`.${team}PlayerDisplay`)
  PlayerContainer.innerHTML = ""

  players.forEach(player => {
    const playerBox = document.createElement("div")
    playerBox.classList.add("playerContainer")
    const img = document.createElement("img")
    img.classList.add("playerAliveStatus")

    if (player.alive) {
      img.src = "images/AliveFace.png"
    } else {
      img.src="images/DeadFace.png"
    }

    playerBox.appendChild(img)
    PlayerContainer.appendChild(playerBox)
  })
}

function ScoreboardVisible() {
  const scoreboard = document.querySelector(".ScoreBoardContainer")
  scoreboard.style.display = "flex"
}

function ScoreboardHidden() {
  const scoreboard = document.querySelector(".ScoreBoardContainer")
  scoreboard.style.display = "none"
}















