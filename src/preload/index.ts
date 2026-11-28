import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import {
  BRIDGE_GLOBAL_NAME,
  EVENT_CHANNELS,
  IPC_CHANNELS,
  toHarnessPlatform,
  type HarnessBridge,
} from '../shared/bridge';
import type { HumanActionRequest, HumanActionResult } from '../shared/human-actions';
import type {
  ProjectActionRequest,
  ProjectActionResult,
  ProjectsOverview,
} from '../shared/project-overview';

// The only object the renderer can reach. `ipcRenderer` stays inside this
// module: it is used to make the call, never exposed.
const harness: HarnessBridge = {
  getVersion: () => ipcRenderer.invoke(IPC_CHANNELS.getVersion) as Promise<string>,
  platform: toHarnessPlatform(process.platform),
  // The request goes to main as it is; main checks it, the sender and the gesture.
  humanAction: (request: HumanActionRequest) =>
    ipcRenderer.invoke(IPC_CHANNELS.humanAction, request) as Promise<HumanActionResult>,
  projects: {
    list: () => ipcRenderer.invoke(IPC_CHANNELS.projectsList) as Promise<ProjectsOverview>,
    // The request goes to main as it is; main checks it, the sender and the gesture.
    action: (request: ProjectActionRequest) =>
      ipcRenderer.invoke(IPC_CHANNELS.projectAction, request) as Promise<ProjectActionResult>,
    onChanged: (cb: () => void) => {
      // The callback gets no argument, so the IPC event object never reaches the renderer.
      const listener = () => {
        cb();
      };
      ipcRenderer.on(EVENT_CHANNELS.projectsChanged, listener);
      return () => {
        ipcRenderer.removeListener(EVENT_CHANNELS.projectsChanged, listener);
      };
    },
  },
  window: {
    minimize: () => ipcRenderer.invoke(IPC_CHANNELS.windowMinimize) as Promise<void>,
    toggleMaximize: () => ipcRenderer.invoke(IPC_CHANNELS.windowToggleMaximize) as Promise<void>,
    close: () => ipcRenderer.invoke(IPC_CHANNELS.windowClose) as Promise<void>,
    isMaximized: () => ipcRenderer.invoke(IPC_CHANNELS.windowIsMaximized) as Promise<boolean>,
    onMaximizedChange: (cb: (maximized: boolean) => void) => {
      // The callback gets the boolean only, never the IPC event object.
      const listener = (_event: IpcRendererEvent, maximized: unknown) => {
        cb(maximized === true);
      };
      ipcRenderer.on(EVENT_CHANNELS.windowMaximizedChanged, listener);
      return () => {
        ipcRenderer.removeListener(EVENT_CHANNELS.windowMaximizedChanged, listener);
      };
    },
  },
};

contextBridge.exposeInMainWorld(BRIDGE_GLOBAL_NAME, harness);
