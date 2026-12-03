// =====================================================
//  PRTPL — preload: the only bridge between the page and the database.
//  Exposes a fixed list of functions. The page cannot reach Node or the
//  database password directly.
// =====================================================
const { contextBridge, ipcRenderer } = require('electron');

// Each call returns the data, or throws an Error with a readable message.
const call = channel => async (...args) => {
  const res = await ipcRenderer.invoke(channel, ...args);
  if (!res || !res.ok) throw new Error((res && res.error) || 'Database error.');
  return res.data;
};

contextBridge.exposeInMainWorld('prtplDb', {
  testConnection: call('db:test'),
  loadAll: call('db:loadAll'),
  addVehicle: call('db:addVehicle'),
  updateVehicle: call('db:updateVehicle'),
  deleteVehicle: call('db:deleteVehicle'),
  addColumn: call('db:addColumn'),
  importVehicles: call('db:importVehicles'),
  clearLog: call('db:clearLog')
});
