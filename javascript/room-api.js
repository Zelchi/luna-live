(() => {
    const STATUS_TIMEOUT_MS = 5000;
    const JSON_TYPE = 'application/json';

    function endpoint() {
        const value = window.ASTRA && window.ASTRA.roomApiEndpoint;
        return typeof value === 'string' && value.trim() ? value.trim() : null;
    }

    async function checkStatus(code) {
        if (!code) return null;
        const url = endpoint();
        if (!url) return { exists: true, fallback: true };
        const controller = typeof AbortController === 'function' ? new AbortController() : null;
        const giveUp = setTimeout(() => controller?.abort(), STATUS_TIMEOUT_MS);
        try {
            const response = await fetch(
                `${url}?code=${encodeURIComponent(code)}`,
                controller ? { signal: controller.signal } : undefined,
            );
            if (response.ok) return await response.json();
        } catch (_) {
        } finally {
            clearTimeout(giveUp);
        }
        return { exists: true, fallback: true };
    }

    function postBody(url, body) {
        fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': JSON_TYPE },
            body,
            keepalive: true,
        }).catch(() => { });
    }

    function notify(payload) {
        const url = endpoint();
        if (!url) return;
        postBody(url, JSON.stringify(payload));
    }

    function sendExit(payload) {
        const url = endpoint();
        if (!url) return;
        const body = JSON.stringify(payload);
        if (navigator.sendBeacon) {
            navigator.sendBeacon(url, new Blob([body], { type: JSON_TYPE }));
        } else {
            postBody(url, body);
        }
    }

    window.LunaRoomApi = { checkStatus, notify, sendExit };
})();
