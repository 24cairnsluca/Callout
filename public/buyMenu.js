const buyMenu = document.querySelector("#entirebuyMenu")
let buyPhase = false
let isBuyMenuOpen = false
let weaponsInformation = {}

socket.on("buyPhaseOver", () => {
  buyMenu.style.display = "none"
  isBuyMenuOpen = false
  buyPhase = false
  HUD.style.display = "flex"
  scoreboard.style.display = "flex"
})

socket.on("buyPhaseStarted", () => {
  buyPhase = true
  console.log("Buy phase started!")
  
  
  const weaponElements = document.querySelectorAll(".weapon, .Meleeweapon, .Item")
  weaponElements.forEach((weaponEl) => {
    weaponEl.classList.remove("owned")
    weaponEl.classList.remove("unaffordable")
    
    const progressBar = weaponEl.querySelector(".BuyProgressBar")
    if (progressBar) {
      progressBar.style.width = "0%"
    }
  })
  
  setTimeout(() => {
    updateWeaponAffordability()
  }, 100)
})

socket.on("playerUpdated", (updatedPlayer) => {
  console.log("Player updated from server:", updatedPlayer)
  players[socket.id] = updatedPlayer
  updateWeaponAffordability()
  updateInventoryDisplay()
})


const HUD = document.getElementById("playerInventoryHUD")
const scoreboard = document.querySelector(".ScoreBoardContainer")

document.addEventListener("keydown", (event) => {
  if (event.key === "Tab" && buyPhase) { 
    event.preventDefault()
    if (!isBuyMenuOpen && buyPhase) {
      buyMenu.style.display = "flex"
      HUD.style.display = "none"
      scoreboard.style.display = "none"
      isBuyMenuOpen = true
      console.log("Buy menu opened")
    } else {
      buyMenu.style.display = "none"
      isBuyMenuOpen = false
      HUD.style.display = "flex"
      scoreboard.style.display = "flex"
      console.log("Buy menu closed")
    }
  }
})

document.addEventListener("click", (event) => {
  if (isBuyMenuOpen && !buyMenu.contains(event.target)) {
    buyMenu.style.display = "none"
    isBuyMenuOpen = false
    HUD.style.display = "flex"
  }
})

socket.on("weaponInfo", (weapons) => {
  weaponsInformation = weapons.weaponsInfo
  console.log("Received weapon info:", weaponsInformation)
  updateWeaponPrices()
})

const descTitle = document.getElementById("descTitle")
const descText = document.getElementById("descText")
const weaponGif = document.getElementById("weaponGif")
const PlayerCoinsDisplay = document.getElementById("playerCurrency")

function updateWeaponPrices() {
  const weaponElements = document.querySelectorAll(".weapon, .Meleeweapon, .Item")
  
  weaponElements.forEach((weaponEl) => {
    const weaponName = weaponEl.dataset.weapon
    const itemData = weaponsInformation[weaponName]
    
    if (!itemData) {
      console.warn(`No data found for weapon: ${weaponName}`)
      return
    }
    
    const priceEl = weaponEl.querySelector(".weaponPrice")
    const nameEl = weaponEl.querySelector(".weaponName")
    const imgEl = weaponEl.querySelector(".weaponImage img, .ItemImage")
  
    if (priceEl) {
      priceEl.textContent = `$${itemData.price}`
    }
    if (nameEl) {
      nameEl.textContent = itemData.name
    }
    if (imgEl) {
      imgEl.src = itemData.image
    }

    weaponEl.addEventListener("click", () => {
      console.log("clicked: ", weaponName)
      
      if (!players[socket.id] || !buyPhase) {
        console.log("Cannot buy - not in buy phase or player doesn't exist")
        return
      }
      const isWeapon = itemData.damage !== undefined && itemData.fireRate !== undefined
      
      if (isWeapon) {
        const currentWeapons = players[socket.id].inventory.filter(item => 
          item.damage !== undefined && item.fireRate !== undefined
        )
        
        if (currentWeapons.length >= 3) {
          showPurchaseNotification("Maximum 3 weapons allowed!", false)
          return
        }
        
        if (players[socket.id].purchasedWeapons && 
            players[socket.id].purchasedWeapons.includes(weaponName)) {
          showPurchaseNotification("Already purchased this weapon!", false)
          return
        }
      }
      
      const currentCount = players[socket.id].inventory.filter(item => 
        item.name === itemData.name
      ).length
      
      if (players[socket.id].coins >= itemData.price && currentCount < itemData.maxStackSize) {
        addItem(weaponName)
      } else {
        if (players[socket.id].coins < itemData.price) {
          showPurchaseNotification("Not enough coins!", false)
        } else if (currentCount >= itemData.maxStackSize) {
          showPurchaseNotification("Maximum stack size reached!", false)
        }
      }
    })

    weaponEl.addEventListener("mouseenter", () => {
      updateStatsForWeapon(weaponName)
    })
  })
}

function updateBuyProgressBar(weaponName, weaponEl, count) {
  const progressBar = weaponEl.querySelector(".BuyProgressBar")
  if (!progressBar) return

  const percent = (count / weaponsInformation[weaponName].maxStackSize) * 100
  progressBar.style.width = percent + "%"
}

function updateWeaponAffordability() {
  if (!players[socket.id]) return
  
  const weaponElements = document.querySelectorAll(".weapon, .Meleeweapon, .Item")

  weaponElements.forEach((weaponEl) => {
    const weaponName = weaponEl.dataset.weapon
    const itemData = weaponsInformation[weaponName]
    if (!itemData) return

    const price = itemData.price
    const maxStack = itemData.maxStackSize
    const count = players[socket.id].inventory.filter(item => 
      item.name === itemData.name
    ).length

    const isWeapon = itemData.damage !== undefined && itemData.fireRate !== undefined
    
   
    const alreadyPurchased = isWeapon && players[socket.id].purchasedWeapons && players[socket.id].purchasedWeapons.includes(weaponName)
    
    const currentWeapons = players[socket.id].inventory.filter(item => 
      item.damage !== undefined && item.fireRate !== undefined
    )
    const weaponLimitReached = isWeapon && currentWeapons.length >= 3

    if (count >= maxStack || alreadyPurchased) {
      weaponEl.classList.add("owned")
      weaponEl.classList.remove("unaffordable")
    } else if (players[socket.id].coins < price || weaponLimitReached) {
      weaponEl.classList.add("unaffordable")
      weaponEl.classList.remove("owned")
    } else {
      weaponEl.classList.remove("unaffordable")
      weaponEl.classList.remove("owned")
    }
    
    const progressBar = weaponEl.querySelector(".BuyProgressBar")
    if (progressBar) {
      const percent = (count / maxStack) * 100
      progressBar.style.width = percent + "%"
    }
  })
  
  if (PlayerCoinsDisplay) {
    PlayerCoinsDisplay.textContent = `$${players[socket.id].coins}`
  }
}

function updateStatsForWeapon(weaponName) {
  const item = weaponsInformation[weaponName]
  
  if (item.damage !== undefined) {
    setStatBar("damage", item.damage)
  } else {
    setStatBar("damage", "Na")
  }

  if (item.fireRate !== undefined) {
    setStatBar("fireRate", item.fireRate)
  } else {
    setStatBar("fireRate", "Na")
  }

  if (item.magazineSize !== undefined) {
    setStatBar("magSize", item.magazineSize)
  } else {
    setStatBar("magSize", "Na")
  }

  if (item.reloadSpeed !== undefined) {
    setStatBar("reloadSpeed", item.reloadSpeed)
  } else {
    setStatBar("reloadSpeed", "Na")
  }

  if (item.description) {
    descText.textContent = item.description
  } else {
    descText.textContent = "No description available."
  }

  descTitle.textContent = weaponName
  
  if (item.gif && weaponGif) {
    weaponGif.src = item.gif
  } else if (weaponGif) {
    weaponGif.src = ""
  }
}

function setStatBar(stat, value) {
  const bar = document.querySelector(`.StatProgressBackground[data-stat="${stat}"]`)
  if (!bar) return

  if (value == "Na") {
    bar.style.width = "100%"
    bar.style.background = "#be2a2aff"
  } else {
    let percent = value / maxStats[stat]
    percent = Math.max(0, Math.min(1, percent))
    bar.style.background = "#26e229"
    bar.style.width = (percent * 100) + "%"
  }
}

const maxStats = {
  damage: 100,
  fireRate: 1000,
  magSize: 40,
  reloadSpeed: 4000,
}