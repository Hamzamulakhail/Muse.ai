"use strict";

// Fail-closed Kill Switch default: blocks all traffic until the native app explicitly sets mode.
let activeProxy = {
  mode: "block",
  host: "127.0.0.1",
  port: 1
};

let nativePort = null;

function connectToNative() {
  try {
    nativePort = browser.runtime.connectNative("muse_proxy");
    nativePort.onMessage.addListener((msg) => {
      if (msg && typeof msg === "object") {
        const mode = msg.mode === "direct" ? "direct" : (msg.mode === "http" ? "http" : "block");
        activeProxy = {
          mode: mode,
          host: typeof msg.host === "string" && msg.host.length > 0 ? msg.host : "127.0.0.1",
          port: Number(msg.port) > 0 ? Number(msg.port) : 1
        };
        if (msg.requestId !== undefined) {
          try {
            nativePort.postMessage({ ack: msg.requestId, mode: activeProxy.mode });
          } catch (_err) {
            // Ignore disconnected port errors.
          }
        }
      }
    });
    nativePort.onDisconnect.addListener(() => {
      nativePort = null;
      activeProxy = { mode: "block", host: "127.0.0.1", port: 1 };
      setTimeout(connectToNative, 300);
    });
  } catch (_err) {
    setTimeout(connectToNative, 300);
  }
}

browser.proxy.onRequest.addListener(
  () => {
    if (activeProxy.mode === "direct") {
      return { type: "direct" };
    }
    if (activeProxy.mode === "http") {
      return {
        type: "http",
        host: activeProxy.host,
        port: activeProxy.port
      };
    }
    // Fail-closed Kill Switch: closed loopback port so zero real IP packets ever leak.
    return {
      type: "http",
      host: "127.0.0.1",
      port: 1
    };
  },
  { urls: ["<all_urls>"] }
);

connectToNative();
