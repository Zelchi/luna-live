window.ASTRA = {

    iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun.cloudflare.com:3478' },
        { urls: 'stun:luna.zelchi.com:3478' },
    ],

    peerServer: {
        secure: true,
        host: '0.peerjs.com',
        port: 443,
        path: '/',
        key: 'peerjs',
    },

    idPrefix: 'luna-',

    roomCodePattern: /^[A-Z0-9]{4,12}$/,

    maxPeers: 5,

    maxUploadBitrate: 25_000_000,

};
