import { app } from 'electron'
import path from 'node:path'
import Application from './Application'
import { registerImageProtocolScheme } from './core/ImageCache'
import Launcher from './Launcher'

registerImageProtocolScheme()

function main(): void {
  if (!app.isPackaged) {
    app.setPath('userData', path.join(app.getPath('appData'), 'bilimux-dev'))
  }

  const application = new Application()
  new Launcher(application)
}

main()
