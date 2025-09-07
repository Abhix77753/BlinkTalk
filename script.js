let localStream, peerConnection;
const config = { iceServers: [{ urls: "stun:stun.l.google.com:19302" }] };
const socket = new WebSocket(`ws://${window.location.host}`);

const myVideo = document.getElementById('my-video');
const strangerVideo = document.getElementById('stranger-video');
const chatOverlay = document.getElementById('chat-overlay');
const chatInput = document.getElementById('chat-input');
const sendBtn = document.getElementById('send-btn');
const nextBtn = document.getElementById('next-btn');
const muteBtn = document.getElementById('mute-btn');
const cameraBtn = document.getElementById('camera-btn');
const fullscreenBtn = document.getElementById('fullscreen-btn');
const activeUsers = document.getElementById('active-users');

// Initialize media
async function initMedia() {
    localStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
    myVideo.srcObject = localStream;
}

// WebSocket
socket.onopen = () => socket.send(JSON.stringify({ type: 'join_queue' }));

socket.onmessage = async (msg) => {
    const data = JSON.parse(msg.data);

    switch(data.type) {
        case 'offer_request':
            await createPeer(true);
            break;

        case 'offer':
            await createPeer(false, data.offer);
            break;

        case 'answer':
            await peerConnection.setRemoteDescription(new RTCSessionDescription(data.answer));
            break;

        case 'ice-candidate':
            if(peerConnection) await peerConnection.addIceCandidate(data.candidate);
            break;

        case 'user_count':
            activeUsers.innerText = `Active: ${data.count}`;
            break;

        case 'message':
            addMessage(data.message, 'stranger');
            break;

        case 'stranger_left':
            if(peerConnection) peerConnection.close();
            peerConnection = null;
            chatOverlay.innerHTML = '';
            break;
    }
};

// Peer connection
async function createPeer(isCaller, offer=null) {
    peerConnection = new RTCPeerConnection(config);
    localStream.getTracks().forEach(track => peerConnection.addTrack(track, localStream));

    peerConnection.ontrack = e => { strangerVideo.srcObject = e.streams[0]; };
    peerConnection.onicecandidate = e => {
        if(e.candidate) socket.send(JSON.stringify({ type: 'ice-candidate', candidate: e.candidate }));
    };

    if(isCaller) {
        const offerDesc = await peerConnection.createOffer();
        await peerConnection.setLocalDescription(offerDesc);
        socket.send(JSON.stringify({ type: 'offer', offer: offerDesc }));
    } else {
        await peerConnection.setRemoteDescription(new RTCSessionDescription(offer));
        const answer = await peerConnection.createAnswer();
        await peerConnection.setLocalDescription(answer);
        socket.send(JSON.stringify({ type: 'answer', answer }));
    }
}

// Messaging
sendBtn.onclick = () => {
    const msg = chatInput.value;
    if(!msg.trim()) return;
    addMessage(msg, 'me');
    socket.send(JSON.stringify({ type: 'message', message: msg }));
    chatInput.value = '';
};

function addMessage(msg, sender) {
    const bubble = document.createElement('div');
    bubble.className = `chat-bubble chat-${sender}`;
    bubble.innerText = msg;
    chatOverlay.appendChild(bubble);
}

// Controls
muteBtn.onclick = () => localStream.getAudioTracks()[0].enabled = !localStream.getAudioTracks()[0].enabled;
cameraBtn.onclick = () => localStream.getVideoTracks()[0].enabled = !localStream.getVideoTracks()[0].enabled;
fullscreenBtn.onclick = () => document.documentElement.requestFullscreen();
nextBtn.onclick = () => {
    if(peerConnection) peerConnection.close();
    peerConnection = null;
    chatOverlay.innerHTML = '';
    socket.send(JSON.stringify({ type: 'next' }));
};

// Init
initMedia();