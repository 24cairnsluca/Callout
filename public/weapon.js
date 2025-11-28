
let bullets = []
const player = players[socket.id]


class Bullet {
  constructor(x, y, target) {
    this.pos = createVector(x, y);
    this.seek = target.sub(this.pos).setMag(5);
    this.pos.add(this.seek.copy().setMag(20));
  }
  move() {
    this.pos.add(this.seek);
  }
  show() {
    circle(this.pos.x, this.pos.y, 20);
  }
  
}

function mousePressed() {
  target = createVector(mouseX, mouseY);
  bullets.push(new Bullet(player.x,player.y, target));
}