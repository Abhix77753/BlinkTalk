const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const path = require('path');

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

const PORT = process.env.PORT || 3000;

// Serve frontend
app.use(express.static(path.join(__dirname)));

let waitingUser = null;
let users = new Set();

// Broadcast active users count
function broadcastUserCount() {
    const msg = JSON.stringify({ type: 'user_count', count: users.size });
    users.forEach(u => u.send(msg));
}

wss.on('connection', (ws) => {
    users.add(ws);
    broadcastUserCount();

    ws.on('message', (message) => {
        const data = JSON.parse(message);

        switch(data.type) {
            case 'join_queue':
                if(waitingUser && waitingUser !== ws) {
                    ws.partner = waitingUser;
                    waitingUser.partner = ws;

                    ws.send(JSON.stringify({ type: 'offer_request' }));
                    waitingUser.send(JSON.stringify({ type: 'offer_request' }));

                    waitingUser = null;
                } else {
                    waitingUser = ws;
                }
                break;

            case 'offer':
            case 'answer':
            case 'ice-candidate':
            case 'message':
                if(ws.partner) ws.partner.send(message);
                break;

            case 'next':
                if(ws.partner) {
                    ws.partner.send(JSON.stringify({ type: 'stranger_left' }));
                    ws.partner.partner = null;
                }
                ws.partner = null;
                ws.send(JSON.stringify({ type: 'rejoin_queue' }));
                break;
        }
    });

    ws.on('close', () => {
        users.delete(ws);
        if(ws.partner) ws.partner.partner = null;
        if(waitingUser === ws) waitingUser = null;
        broadcastUserCount();
    });
});

server.listen(PORT, () => console.log(`BlinkTalk server running on port ${PORT}`));