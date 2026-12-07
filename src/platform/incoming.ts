import { registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import { useEffect } from 'react'
import { useNavigate } from 'react-router'
import { isNative } from './index'

/** Natives Plugin: android/app/src/main/java/de/szanegym/app/IncomingSharePlugin.java */
interface IncomingSharePlugin {
  consume(): Promise<{ text?: string }>
  addListener(event: 'received', cb: () => void): Promise<PluginListenerHandle>
}

const IncomingShare = registerPlugin<IncomingSharePlugin>('IncomingShare')

/**
 * Android: Öffnet den Import-Screen, wenn ein Plan per „Öffnen mit“/„Teilen“ ankommt –
 * beim Kaltstart und während die App läuft. Im Browser/iPhone ohne Funktion.
 */
export function useIncomingShare() {
  const navigate = useNavigate()
  useEffect(() => {
    if (!isNative()) return
    const take = async () => {
      const { text } = await IncomingShare.consume()
      if (text) navigate('/import', { state: { text } })
    }
    void take()
    const sub = IncomingShare.addListener('received', () => void take())
    return () => void sub.then((s) => s.remove())
  }, [navigate])
}
