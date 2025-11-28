class Weapon {
  constructor(config) {
    this.name = config.name;
    this.damage = config.damage;
    this.fireRate = config.fireRate; 
    this.magazineSize = config.magazineSize;
    this.reloadTime = config.reloadTime;
    this.bulletSpeed = config.bulletSpeed;
    this.bulletSize = config.bulletSize;
    
    this.ammo = this.magazineSize;
    this.lastShotTime = 0;
    this.isReloading = false;
    this.reloadStartTime = 0;
  }

  canShoot(currentTime) {
    if (this.isReloading) return false;
    if (this.ammo <= 0) return false;
    if (currentTime - this.lastShotTime < this.fireRate) return false;
    return true;
  }

  shoot(currentTime) {
    if (!this.canShoot(currentTime)) return false;
    
    this.ammo--;
    this.lastShotTime = currentTime;
    
    if (this.ammo === 0) {
      this.startReload(currentTime);
    }
    
    return true;
  }

  startReload(currentTime) {
    if (this.isReloading) return false;
    if (this.ammo === this.magazineSize) return false; // Already full
    
    this.isReloading = true;
    this.reloadStartTime = currentTime;
    return true;
  }

  update(currentTime) {
    if (this.isReloading) {
      if (currentTime - this.reloadStartTime >= this.reloadTime) {
        this.ammo = this.magazineSize;
        this.isReloading = false;
      }
    }
  }

  getReloadProgress() {
    if (!this.isReloading) return 1; 
    const elapsed = Date.now() - this.reloadStartTime;
    return Math.min(elapsed / this.reloadTime, 1);
  }

  clone() {
    const cloned = new Weapon({
      name: this.name,
      damage: this.damage,
      fireRate: this.fireRate,
      magazineSize: this.magazineSize,
      reloadTime: this.reloadTime,
      bulletSpeed: this.bulletSpeed,
      bulletSize: this.bulletSize
    });
    cloned.ammo = this.ammo;
    cloned.lastShotTime = this.lastShotTime;
    cloned.isReloading = this.isReloading;
    cloned.reloadStartTime = this.reloadStartTime;
    return cloned;
  }
}

const WEAPONS = {
  PISTOL: new Weapon({
    name: "Pistol",
    damage: 25,
    fireRate: 100,
    magazineSize: 12,
    reloadTime: 800,
    bulletSpeed: 8,
    bulletSize: 4
  }),

  RIFLE: new Weapon({
    name: "Rifle",
    damage: 35,
    fireRate: 80,
    magazineSize: 30,
    reloadTime: 1500,
    bulletSpeed: 10,
    bulletSize: 5
  }),

  SHOTGUN: new Weapon({
    name: "Shotgun",
    damage: 60,
    fireRate: 600,
    magazineSize: 8,
    reloadTime: 2000,
    bulletSpeed: 7,
    bulletSize: 8
  }),

  SMG: new Weapon({
    name: "SMG",
    damage: 15,
    fireRate: 50,
    magazineSize: 25,
    reloadTime: 1200,
    bulletSpeed: 9,
    bulletSize: 3
  })
};