import { useEffect, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import { Marker } from 'maplibre-gl'
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import {
  AlertTriangle,
  ChevronDown,
  Droplets,
  MapPin,
  Navigation,
  Plus,
  Route,
  ThumbsUp,
  X,
} from 'lucide-react'

maplibregl.setWorkerUrl(maplibreWorkerUrl)

type IncidentType = 'water' | 'pothole' | 'road'

type Incident = {
  id: number
  type: IncidentType
  title: string
  location: string
  detail: string
  lng: number
  lat: number
  confirmations: number
  time: string
}

const initialIncidents: Incident[] = [
  {
    id: 1,
    type: 'water',
    title: 'Inundación',
    location: 'Urdesa Central / Víctor Emilio Estrada',
    detail: 'Agua acumulada en el carril sur por lluvias y pleamar.',
    lng: -79.9108,
    lat: -2.1804,
    confirmations: 18,
    time: 'Hace 12 min',
  },
  {
    id: 2,
    type: 'pothole',
    title: 'Bache profundo',
    location: 'Av. Juan Tanca Marengo',
    detail: 'Hueco en el carril derecho, frente a la entrada de Urdesa.',
    lng: -79.9208,
    lat: -2.1497,
    confirmations: 9,
    time: 'Hace 24 min',
  },
  {
    id: 3,
    type: 'road',
    title: 'Cierre vial',
    location: 'Túnel San Eduardo',
    detail: 'Paso cerrado temporalmente por mantenimiento y charcos.',
    lng: -79.8895,
    lat: -2.1631,
    confirmations: 31,
    time: 'Hace 8 min',
  },
]

const typeConfig = {
  water: { label: 'Agua', symbol: '≋', className: 'marker-water' },
  pothole: { label: 'Bache', symbol: '!', className: 'marker-pothole' },
  road: { label: 'Cierre', symbol: '×', className: 'marker-road' },
}

function App() {
  const mapContainer = useRef<HTMLDivElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const markerRefs = useRef<Marker[]>([])
  const [incidents, setIncidents] = useState(initialIncidents)
  const [selected, setSelected] = useState<Incident | null>(null)
  const [routesOpen, setRoutesOpen] = useState(false)
  const [reportOpen, setReportOpen] = useState(false)
  const [gpsState, setGpsState] = useState('')
  const [mapStyle, setMapStyle] = useState(
    'https://demotiles.maplibre.org/style.json',
  )

  useEffect(() => {
    if (!mapContainer.current) return

    const map = new maplibregl.Map({
      container: mapContainer.current,
      style: mapStyle,
      center: [-79.9224, -2.1709],
      zoom: 12,
      attributionControl: false,
    })

    mapRef.current = map
    try {
      map.resize()
    } catch (resizeError) {
      console.warn('[VíaSegura map resize]', resizeError)
    }

    const handleWindowResize = () => {
      try {
        map.resize()
      } catch (resizeError) {
        console.warn('[VíaSegura map resize]', resizeError)
      }
    }
    window.addEventListener('resize', handleWindowResize)

    map.on('error', (event) => {
      console.warn('[VíaSegura map error]', event.error ?? event)
    })

    const handleMapLoad = () => {
      window.requestAnimationFrame(() => {
        try {
          if (!map.isStyleLoaded()) {
            map.once('style.load', handleMapLoad)
            return
          }

          map.resize()
          const canvas = map.getCanvas()
          const container = mapContainer.current
          let styleLayerCount = 0

          try {
            styleLayerCount = map.getStyle()?.layers?.length ?? 0
          } catch (styleError) {
            console.warn('[VíaSegura map style]', styleError)
          }

          console.log('[VíaSegura map load]', {
            canvas: {
              width: canvas.width,
              height: canvas.height,
              clientWidth: canvas.clientWidth,
              clientHeight: canvas.clientHeight,
            },
            container: {
              width: container?.clientWidth ?? 0,
              height: container?.clientHeight ?? 0,
              clientHeight: container?.clientHeight ?? 0,
            },
            styleLayers: styleLayerCount,
          })
        } catch (loadError) {
          console.warn('[VíaSegura map load]', loadError)
        }
      })
    }

    map.once('load', handleMapLoad)
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right')
    map.addControl(new maplibregl.GeolocateControl({
      positionOptions: { enableHighAccuracy: true },
      trackUserLocation: true,
    }), 'bottom-right')

    return () => {
      window.removeEventListener('resize', handleWindowResize)
      markerRefs.current.forEach((marker) => marker.remove())
      map.remove()
      mapRef.current = null
    }
  }, [mapStyle])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return

    markerRefs.current.forEach((marker) => marker.remove())
    markerRefs.current = []

    incidents.forEach((incident) => {
      const config = typeConfig[incident.type]
      const element = document.createElement('button')
      element.type = 'button'
      element.className = `app-marker ${config.className}`
      element.textContent = config.symbol
      element.setAttribute('aria-label', `${config.label}: ${incident.location}`)
      element.addEventListener('click', () => setSelected(incident))

      const marker = new Marker({ element })
        .setLngLat([incident.lng, incident.lat])
        .addTo(map)
      markerRefs.current.push(marker)
    })
  }, [incidents])

  const reportIncident = (type: IncidentType) => {
    setReportOpen(false)
    setGpsState('Obteniendo ubicación...')

    const addReport = (lng: number, lat: number) => {
      const config = typeConfig[type]
      const report: Incident = {
        id: Date.now(),
        type,
        title: config.label === 'Agua' ? 'Acumulación de agua' : config.label === 'Bache' ? 'Bache reportado' : 'Cierre reportado',
        location: 'Mi ubicación',
        detail: `Reporte nuevo de ${config.label.toLowerCase()}. Verifica las condiciones antes de continuar.`,
        lng,
        lat,
        confirmations: 1,
        time: 'Ahora',
      }
      setIncidents((current) => [...current, report])
      setSelected(report)
      setGpsState('Ubicación registrada')
      mapRef.current?.flyTo({ center: [lng, lat], zoom: 14, duration: 700 })
    }

    if (!navigator.geolocation) {
      addReport(-79.9224, -2.1709)
      return
    }

    navigator.geolocation.getCurrentPosition(
      (position) => addReport(position.coords.longitude, position.coords.latitude),
      () => addReport(-79.9224, -2.1709),
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 },
    )
  }

  const confirmIncident = () => {
    if (!selected) return
    setIncidents((current) => current.map((incident) =>
      incident.id === selected.id
        ? { ...incident, confirmations: incident.confirmations + 1 }
        : incident,
    ))
    setSelected((current) => current ? { ...current, confirmations: current.confirmations + 1 } : null)
  }

  const clearIncident = () => {
    if (!selected) return
    setIncidents((current) => current.filter((incident) => incident.id !== selected.id))
    setSelected(null)
  }

  const wazeUrl = 'https://www.waze.com/ul?ll=-2.1709%2C-79.9224&navigate=yes'

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-slate-950">
      <div
        ref={mapContainer}
        className="absolute inset-0 z-0 w-full h-full"
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
      />

      <header className="absolute top-3 left-3 right-3 z-20 flex items-start gap-2 sm:top-5 sm:left-5 sm:right-5">
        <div className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl border border-white/10 bg-slate-950/92 px-3 py-2.5 text-white shadow-2xl backdrop-blur-xl sm:px-4">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-slate-800">
            <AlertTriangle className="h-5 w-5 text-red-400" />
          </div>
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">VíaSegura GYE</p>
            <p className="truncate text-xs font-semibold text-white sm:text-sm">
              Riesgo de Inundación: <span className="text-red-400">ALTO</span>
            </p>
            <p className="hidden text-[10px] text-slate-400 sm:block">Lluvia + Pleamar</p>
          </div>
        </div>

        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => setRoutesOpen((open) => !open)}
            className="flex h-[58px] items-center gap-2 rounded-2xl border border-white/10 bg-slate-950/92 px-3 text-sm font-bold text-white shadow-2xl backdrop-blur-xl sm:px-4"
          >
            <Route className="h-5 w-5 text-blue-400" />
            <span className="hidden sm:inline">Mis Rutas</span>
            <ChevronDown className={`h-4 w-4 transition-transform ${routesOpen ? 'rotate-180' : ''}`} />
          </button>

          {routesOpen && (
            <div className="absolute right-0 mt-2 w-72 overflow-hidden rounded-2xl border border-white/10 bg-slate-950/95 p-2 shadow-2xl backdrop-blur-xl">
              <a
                href={wazeUrl}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-3 rounded-xl px-3 py-3 hover:bg-white/5"
              >
                <div className="grid h-9 w-9 place-items-center rounded-lg bg-blue-500/15">
                  <Navigation className="h-5 w-5 text-blue-400" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold">Vía a la Costa</p>
                  <p className="text-xs text-slate-400">Centro → Norte</p>
                </div>
                <span className="text-xs font-bold text-blue-400">Waze</span>
              </a>
            </div>
          )}
        </div>
      </header>

      {gpsState && (
        <div className="absolute left-1/2 top-[82px] z-20 -translate-x-1/2 rounded-full bg-slate-950/90 px-3 py-1.5 text-xs font-semibold text-slate-200 shadow-lg">
          {gpsState}
        </div>
      )}

      <button
        type="button"
        onClick={() => setMapStyle((style) =>
          style === 'https://demotiles.maplibre.org/style.json'
            ? 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json'
            : 'https://demotiles.maplibre.org/style.json',
        )}
        className="absolute top-[82px] right-4 z-20 rounded-full border border-white/10 bg-slate-950/90 px-3 py-1.5 text-xs font-bold text-white shadow-lg backdrop-blur-xl sm:right-5"
      >
        {mapStyle === 'https://demotiles.maplibre.org/style.json' ? 'Estilo: Demo' : 'Estilo: Carto'}
      </button>

      <div className="absolute bottom-24 right-4 z-20 flex flex-col items-end gap-2 sm:bottom-6">
        {reportOpen && (
          <div className="mb-1 w-52 rounded-2xl border border-white/10 bg-slate-950/95 p-2 shadow-2xl backdrop-blur-xl">
            {(Object.keys(typeConfig) as IncidentType[]).map((type) => {
              const config = typeConfig[type]
              return (
                <button
                  key={type}
                  type="button"
                  onClick={() => reportIncident(type)}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-bold text-white hover:bg-white/5"
                >
                  <span className={`grid h-8 w-8 place-items-center rounded-full ${config.className}`}>
                    {config.symbol}
                  </span>
                  {config.label}
                </button>
              )
            })}
          </div>
        )}
        <button
          type="button"
          onClick={() => setReportOpen((open) => !open)}
          className="flex h-14 items-center gap-2 rounded-full bg-blue-600 px-5 text-base font-extrabold text-white shadow-[0_10px_30px_rgba(37,99,235,0.45)] transition-transform active:scale-95"
        >
          {reportOpen ? <X className="h-5 w-5" /> : <Plus className="h-6 w-6" />}
          Reportar
        </button>
      </div>

      {selected && (
        <section className="absolute bottom-0 left-0 right-0 z-30 rounded-t-[28px] border-t border-white/10 bg-slate-950/97 px-5 pb-6 pt-3 shadow-[0_-16px_40px_rgba(0,0,0,0.45)] backdrop-blur-xl sm:left-1/2 sm:right-auto sm:w-[420px] sm:-translate-x-1/2">
          <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-slate-600" />
          <button
            type="button"
            onClick={() => setSelected(null)}
            className="absolute right-4 top-4 grid h-8 w-8 place-items-center rounded-full bg-slate-800 text-slate-300"
            aria-label="Cerrar detalles"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="flex items-start gap-3 pr-8">
            <div className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${typeConfig[selected.type].className}`}>
              {selected.type === 'water'
                ? <Droplets className="h-5 w-5" />
                : selected.type === 'pothole'
                  ? <AlertTriangle className="h-5 w-5" />
                  : <MapPin className="h-5 w-5" />}
            </div>
            <div>
              <p className="text-lg font-extrabold text-white">{selected.title}</p>
              <p className="text-sm font-semibold text-slate-300">{selected.location}</p>
            </div>
          </div>

          <p className="mt-4 text-sm leading-5 text-slate-300">{selected.detail}</p>
          <p className="mt-2 text-xs text-slate-500">{selected.time} · {selected.confirmations} confirmaciones</p>

          <div className="mt-4 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={confirmIncident}
              className="flex h-11 items-center justify-center gap-2 rounded-xl bg-slate-800 text-sm font-bold text-white"
            >
              <ThumbsUp className="h-4 w-4" />
              Sigue ahí
            </button>
            <button
              type="button"
              onClick={clearIncident}
              className="h-11 rounded-xl bg-emerald-500 text-sm font-extrabold text-slate-950"
            >
              Ya despejado
            </button>
          </div>
        </section>
      )}
    </main>
  )
}

export default App
