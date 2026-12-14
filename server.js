const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const crypto = require("crypto");

const app = express();
const server = http.createServer(app);
const io = new Server(server);
app.use(express.static("public"));

const PORT = process.env.PORT || 3000;
const rooms = new Map();

const spaces = [
  { name: "출발", price: 0, rent: 0, kind: "start" },
  { name: "서울", price: 180, rent: 30, color: "#e76f51" },
  { name: "후쿠오카", price: 120, rent: 20, color: "#e76f51" },
  { name: "황금열쇠", price: 0, rent: 0, kind: "chance" },
  { name: "부산", price: 150, rent: 25, color: "#e76f51" },
  { name: "도쿄", price: 250, rent: 45, color: "#2a9d8f" },
  { name: "타이베이", price: 160, rent: 28, color: "#2a9d8f" },
  { name: "휴식", price: 0, rent: 0, kind: "rest" },
  { name: "오사카", price: 220, rent: 40, color: "#2a9d8f" },
  { name: "싱가포르", price: 280, rent: 55, color: "#457b9d" },
  { name: "방콕", price: 170, rent: 30, color: "#457b9d" },
  { name: "황금열쇠", price: 0, rent: 0, kind: "chance" },
  { name: "파리", price: 350, rent: 70, color: "#f4a261" },
  { name: "런던", price: 380, rent: 80, color: "#f4a261" },
  { name: "뉴욕", price: 420, rent: 90, color: "#9b5de5" },
  { name: "무인도", price: 0, rent: 0, kind: "island" }
];

function publicRoom(room) {
  return {
    code: room.code,
    players: room.players.map(p => ({ id: p.id, name: p.name, pos: p.pos, money: p.money, bankrupt: p.bankrupt })),
    properties: room.properties,
    turn: room.turn,
    phase: room.phase,
    lastRoll: room.lastRoll,
    message: room.message,
    spaces
  };
}
function broadcast(room) { io.to(room.code).emit("state", publicRoom(room)); }
function say(room, message) { room.message = message; }
function nextTurn(room) {
  if (room.players.every(p => p.bankrupt)) return;
  let tries = 0;
  do { room.turn = (room.turn + 1) % room.players.length; tries++; }
  while ((room.players[room.turn]?.bankrupt) && tries <= room.players.length);
  room.phase = "roll";
}
function activePlayer(room) { return room.players[room.turn]; }

io.on("connection", socket => {
  socket.on("createRoom", ({ name }) => {
    const code = crypto.randomBytes(3).toString("hex").toUpperCase();
    const room = { code, players: [], properties: {}, turn: 0, phase: "roll", lastRoll: null, message: "방이 만들어졌습니다. 친구를 초대하세요." };
    rooms.set(code, room);
    joinRoom(socket, room, name);
  });
  socket.on("joinRoom", ({ code, name }) => {
    const room = rooms.get(String(code || "").toUpperCase());
    if (!room) return socket.emit("errorMessage", "방을 찾을 수 없습니다.");
    if (room.players.length >= 4) return socket.emit("errorMessage", "방이 가득 찼습니다. 최대 4명까지 참가할 수 있습니다.");
    joinRoom(socket, room, name);
  });
  function joinRoom(socket, room, name) {
    const cleanName = String(name || "").trim().slice(0, 14) || `플레이어 ${room.players.length + 1}`;
    room.players.push({ id: socket.id, name: cleanName, pos: 0, money: 1500, bankrupt: false });
    socket.join(room.code);
    say(room, `${cleanName}님이 참가했습니다. (${room.players.length}/4)`);
    broadcast(room);
  }

  socket.on("roll", () => {
    const room = findRoom(socket);
    if (!room || room.phase !== "roll" || activePlayer(room)?.id !== socket.id) return;
    const player = activePlayer(room);
    const roll = 1 + Math.floor(Math.random() * 6);
    room.lastRoll = roll;
    const old = player.pos;
    player.pos = (player.pos + roll) % spaces.length;
    if (player.pos < old) { player.money += 200; say(room, `${player.name}님이 출발점을 지나 월급 200을 받았습니다.`); }
    else say(room, `${player.name}님이 ${roll}칸 이동했습니다.`);
    const space = spaces[player.pos];
    if (space.kind === "chance") {
      const amount = Math.random() < .5 ? 100 : -100;
      player.money += amount;
      say(room, `${player.name}님 황금열쇠! ${amount > 0 ? "+" : ""}${amount}을(를) 받았습니다.`);
      room.phase = "end";
    } else if (space.kind === "island" || space.kind === "rest" || space.kind === "start") {
      room.phase = "end";
    } else {
      const owner = room.properties[player.pos];
      if (owner === undefined) room.phase = "buy";
      else if (owner !== socket.id) {
        const landlord = room.players.find(p => p.id === owner);
        const rent = space.rent;
        player.money -= rent;
        if (landlord) landlord.money += rent;
        if (player.money < 0) player.bankrupt = true;
        say(room, `${player.name}님이 ${landlord?.name || "소유자"}에게 통행료 ${rent}을(를) 지불했습니다.`);
        room.phase = "end";
      } else room.phase = "end";
    }
    broadcast(room);
  });

  socket.on("buy", () => {
    const room = findRoom(socket);
    if (!room || room.phase !== "buy" || activePlayer(room)?.id !== socket.id) return;
    const p = activePlayer(room), space = spaces[p.pos];
    if (p.money >= space.price) {
      p.money -= space.price;
      room.properties[p.pos] = p.id;
      say(room, `${p.name}님이 ${space.name}을(를) ${space.price}에 구매했습니다.`);
    } else say(room, "잔액이 부족해 구매할 수 없습니다.");
    room.phase = "end";
    broadcast(room);
  });
  socket.on("skipBuy", () => {
    const room = findRoom(socket);
    if (!room || room.phase !== "buy" || activePlayer(room)?.id !== socket.id) return;
    room.phase = "end"; say(room, "구매를 건너뛰었습니다."); broadcast(room);
  });
  socket.on("endTurn", () => {
    const room = findRoom(socket);
    if (!room || room.phase !== "end" || activePlayer(room)?.id !== socket.id) return;
    nextTurn(room);
    say(room, `${activePlayer(room).name}님의 차례입니다.`);
    broadcast(room);
  });
  socket.on("disconnect", () => {
    for (const room of rooms.values()) {
      const idx = room.players.findIndex(p => p.id === socket.id);
      if (idx >= 0) {
        const [left] = room.players.splice(idx, 1);
        for (const [pos, owner] of Object.entries(room.properties)) if (owner === socket.id) delete room.properties[pos];
        if (room.players.length === 0) rooms.delete(room.code);
        else {
          if (room.turn >= room.players.length) room.turn = 0;
          say(room, `${left.name}님이 나갔습니다.`);
          broadcast(room);
        }
        break;
      }
    }
  });
});
function findRoom(socket) { for (const room of rooms.values()) if (room.players.some(p => p.id === socket.id)) return room; return null; }

server.listen(PORT, () => console.log(`Blue Marble server running on ${PORT}`));
