import { app } from 'electron'
import path from 'node:path'
import { registerImageProtocolScheme } from './core/ImageCache'
import Launcher from './Launcher'

registerImageProtocolScheme()

function main(): void {
  if (!app.isPackaged) {
    app.setPath('userData', path.join(app.getPath('appData'), 'bilimux-dev'))
  }

  new Launcher()
}

main()
