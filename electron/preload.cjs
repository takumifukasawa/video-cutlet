const { contextBridge, ipcRenderer } = require("electron");
// ゲームの画面には渡さない。preload は一番外側のページだけで動く。
contextBridge.exposeInMainWorld("cutletApp", {
  onUpdate(listener) {
    const receive = (_, state) => listener(state);
    ipcRenderer.on("update-state", receive);
    ipcRenderer.send("update-ask-state");
    return () => ipcRenderer.off("update-state", receive);
  },
  restart: () => ipcRenderer.send("update-restart"),
});
