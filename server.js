const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const multer = require('multer');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json());

// تخزين مؤقت للرسائل في الذاكرة
let rooms = {
  'المجموعة 1': [],
  'المجموعة 2': [],
  'المجموعة 3': []
};

// إعداد رفع الصور
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, 'public'),
  filename: (req, file, cb) => cb(null, Date.now() + path.extname(file.originalname))
});
const upload = multer({ storage });

io.on('connection', socket => {
  let currentRoom = '';

  // تبديل الغرفة
  socket.on('switch room', ({ from, to }) => {
    if (from) socket.leave(from);
    socket.join(to);
    currentRoom = to;

    socket.emit('previous messages', rooms[to] || []);
    updateCounts();
  });

  // استقبال رسالة نصية
  socket.on('chat message', data => {
    if (!data.name || !data.msg || !currentRoom || !rooms[currentRoom]) return;

    const message = {
      id: Date.now().toString(),
      name: data.name,
      msg: data.msg,
      color: data.color,
      time: new Date().toLocaleString('ar-SY', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
      }),
      senderId: socket.id
    };

    rooms[currentRoom].push(message);
    io.to(currentRoom).emit('chat message', message);
  });

  // حذف رسالة
  socket.on('delete message', ({ id }) => {
    if (!currentRoom || !rooms[currentRoom]) return;
    rooms[currentRoom] = rooms[currentRoom].filter(msg => msg.id !== id);
    io.to(currentRoom).emit('delete message', { id });
  });

  // تحديث عدد المتصلين في كل غرفة
  function updateCounts() {
    const counts = {};
    for (const room in rooms) {
      counts[room] = io.sockets.adapter.rooms.get(room)?.size || 0;
    }
    io.emit('room counts', counts);
  }
});

// استقبال صورة
app.post('/upload', upload.single('image'), (req, res) => {
  const { name, room, color } = req.body;
  if (!name || !room || !rooms[room]) return res.sendStatus(400);

  const message = {
    id: Date.now().toString(),
    name,
    msg: `<img src="${req.file.filename}" style="max-width:200px;">`,
    color,
    time: new Date().toLocaleString('ar-SY', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    }),
    senderId: null
  };

  rooms[room].push(message);
  io.to(room).emit('chat message', message);
  res.sendStatus(200);
});

// تشغيل السيرفر
server.listen(3000, () => {
  console.log('Server running on http://localhost:3000');
});
