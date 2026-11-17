import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Camera, ImagePlus, Minus, Plus, Trash2, Upload } from 'lucide-react'
import { deleteAvatar, uploadAvatar } from '@/api/auth'
import { Avatar } from '@/components/common/Brand'
import LoadingButton from '@/components/common/LoadingButton'
import { ConfirmDialog, Dialog, Sheet } from '@/components/common/Overlay'
import { useAuth } from '@/hooks/useAuth'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { useToast } from '@/hooks/useToast'
import { describeError } from '@/lib/errors'
import { ease } from '@/lib/motion'
import { btn } from '@/lib/styles'
import { cn } from '@/lib/utils'

/*
 * Change profile picture (both roles).
 *
 *  Step 1 "choose":  Choose photo · Take photo (phones) · Remove photo
 *  Step 2 "crop":    circle preview — drag to move, slider/buttons to zoom
 *  Upload:           we draw the visible circle onto a 512×512 canvas and send that
 *                    small JPEG (compressed in the browser = fast on mobile data).
 *
 * The server checks the file again (real image, type, size), so this is only for
 * convenience, never for security.
 */

const ACCEPT = 'image/jpeg,image/png,image/webp'
const MAX_PICK_BYTES = 15 * 1024 * 1024 // originals can be big; we shrink them before upload
const VIEW = 260 // crop circle size in px
const OUTPUT = 512
const MAX_ZOOM = 3

export default function AvatarEditor({ open, onClose }) {
  const { user, updateUser } = useAuth()
  const toast = useToast()
  const isDesktop = useMediaQuery('(min-width: 768px)')
  const isTouch = useMediaQuery('(pointer: coarse)')
  const [image, setImage] = useState(null) // { url, width, height, element }
  const [pickError, setPickError] = useState(null)
  const [uploading, setUploading] = useState(false)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [removing, setRemoving] = useState(false)
  const chooseRef = useRef(null)
  const cameraRef = useRef(null)
  const cropRef = useRef(null)

  // Forget the picked photo (and free its memory).
  const reset = useCallback(() => {
    setImage((current) => {
      if (current) URL.revokeObjectURL(current.url)
      return null
    })
    setPickError(null)
  }, [])
  // Every way of closing goes through here, so the next open starts fresh.
  const finish = () => {
    reset()
    onClose()
  }

  const onPick = async (event) => {
    const file = event.target.files?.[0]
    event.target.value = '' // picking the same file again still triggers onChange
    if (!file) return
    setPickError(null)
    if (!ACCEPT.split(',').includes(file.type)) {
      setPickError('Use a JPG, PNG or WebP photo.')
      return
    }
    if (file.size > MAX_PICK_BYTES) {
      setPickError('This photo is too large. Choose one under 15 MB.')
      return
    }
    const url = URL.createObjectURL(file)
    const element = new Image()
    element.src = url
    try {
      await element.decode()
    } catch {
      URL.revokeObjectURL(url)
      setPickError('This file couldn’t be opened as an image. Try another photo.')
      return
    }
    setImage({ url, width: element.naturalWidth, height: element.naturalHeight, element })
  }

  const close = () => {
    if (uploading) return
    finish()
  }

  const onUpload = async () => {
    if (uploading || !image || !cropRef.current) return // double-tap guard
    setUploading(true)
    const toastId = toast.pending({ key: 'avatar', title: 'Uploading photo…' })
    try {
      const blob = await cropRef.current.toBlob()
      const next = await uploadAvatar(blob, 'avatar.jpg')
      updateUser(next)
      toast.update(toastId, { type: 'success', title: 'Profile photo updated', message: undefined })
      finish()
    } catch (error) {
      toast.update(toastId, { type: 'error', title: 'Couldn’t upload your photo', message: describeError(error) })
    } finally {
      setUploading(false)
    }
  }

  const onRemove = async () => {
    if (removing) return
    setRemoving(true)
    try {
      const next = await deleteAvatar()
      updateUser(next)
      toast.success({ key: 'avatar', title: 'Profile photo removed', message: 'Your initials are shown instead.' })
      setConfirmRemove(false)
      finish()
    } catch (error) {
      toast.error({ key: 'avatar', title: 'Couldn’t remove your photo', message: describeError(error) })
    } finally {
      setRemoving(false)
    }
  }

  const body = (
    <AnimatePresence mode="wait" initial={false}>
      {image ? (
        <motion.div key="crop" initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.2, ease }}>
          <Cropper ref={cropRef} image={image} />
          <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" className={btn.outline} onClick={reset} disabled={uploading}>
              Choose another
            </button>
            <LoadingButton icon={Upload} loading={uploading} loadingText="Uploading…" onClick={onUpload}>
              Save photo
            </LoadingButton>
          </div>
        </motion.div>
      ) : (
        <motion.div key="choose" initial={{ opacity: 0, x: -24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 24 }} transition={{ duration: 0.2, ease }}>
          <div className="flex justify-center py-2">
            <Avatar name={user.full_name} src={user.avatar_url} className="size-28 text-3xl shadow-soft ring-4 ring-white" />
          </div>
          <p className="mt-3 text-center text-sm text-slate">JPG, PNG or WebP. It shows on your profile and in the menu.</p>
          <div aria-live="polite">
            {pickError && <p className="mt-3 rounded-xl bg-danger-tint p-3 text-center text-sm font-medium text-red-700">{pickError}</p>}
          </div>
          <ul className="mt-4 space-y-1">
            <Option icon={ImagePlus} label="Choose photo" hint="From your files or gallery" onClick={() => chooseRef.current?.click()} />
            {isTouch && <Option icon={Camera} label="Take photo" hint="Use your camera" onClick={() => cameraRef.current?.click()} />}
            {user.avatar_url && <Option icon={Trash2} label="Remove photo" hint="Show your initials instead" danger onClick={() => setConfirmRemove(true)} />}
          </ul>
          <input ref={chooseRef} type="file" accept={ACCEPT} className="sr-only" tabIndex={-1} onChange={onPick} aria-hidden />
          <input ref={cameraRef} type="file" accept={ACCEPT} capture="user" className="sr-only" tabIndex={-1} onChange={onPick} aria-hidden />
        </motion.div>
      )}
    </AnimatePresence>
  )

  const title = image ? 'Adjust your photo' : 'Profile photo'
  const description = image ? 'Drag to move. Zoom to fit your face in the circle.' : undefined

  return (
    <>
      {isDesktop ? (
        <Dialog open={open} onClose={close} dismissible={!uploading} title={title} description={description} icon={Camera}>
          {body}
        </Dialog>
      ) : (
        <Sheet open={open} onClose={close} dismissible={!uploading} title={title} description={description} icon={Camera}>
          {body}
        </Sheet>
      )}
      <ConfirmDialog
        open={confirmRemove}
        onClose={() => setConfirmRemove(false)}
        onConfirm={onRemove}
        loading={removing}
        tone="danger"
        title="Remove your profile photo?"
        description="Your initials will be shown instead. You can add a new photo any time."
        confirmLabel="Remove photo"
        loadingText="Removing…"
      />
    </>
  )
}

function Option({ icon: Icon, label, hint, onClick, danger }) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        className={cn(
          'flex min-h-14 w-full items-center gap-3 rounded-2xl px-3 py-2 text-left transition-colors active:scale-[0.99]',
          danger ? 'hover:bg-danger-tint' : 'hover:bg-surface',
        )}
      >
        <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl', danger ? 'bg-danger-tint text-red-700' : 'bg-ocean-tint text-ocean')}>
          <Icon className="size-5" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className={cn('block font-semibold', danger ? 'text-red-700' : 'text-navy')}>{label}</span>
          <span className="block text-sm text-slate">{hint}</span>
        </span>
      </button>
    </li>
  )
}

/**
 * Circle crop. The picture "covers" the circle at zoom 1 (like object-fit: cover).
 * offset = how far the picture is moved from the center, in screen pixels.
 * We clamp it so the circle never shows an empty edge.
 */
function Cropper({ image, ref }) {
  const [zoom, setZoom] = useState(1)
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const drag = useRef(null)

  const base = VIEW / Math.min(image.width, image.height) // scale that makes the short side fill the circle
  const scale = base * zoom
  const shownW = image.width * scale
  const shownH = image.height * scale

  const clamp = useCallback(
    (o, s = scale) => {
      const maxX = Math.max(0, (image.width * s - VIEW) / 2)
      const maxY = Math.max(0, (image.height * s - VIEW) / 2)
      return { x: Math.min(maxX, Math.max(-maxX, o.x)), y: Math.min(maxY, Math.max(-maxY, o.y)) }
    },
    [image, scale],
  )

  const setZoomClamped = (value) => {
    const z = Math.min(MAX_ZOOM, Math.max(1, value))
    setZoom(z)
    setOffset((o) => clamp(o, base * z))
  }

  // Give the parent a way to get the cropped picture.
  useEffect(() => {
    if (!ref) return
    ref.current = {
      toBlob: () =>
        new Promise((resolve, reject) => {
          const canvas = document.createElement('canvas')
          canvas.width = OUTPUT
          canvas.height = OUTPUT
          const ctx = canvas.getContext('2d')
          // Which square of the ORIGINAL picture is inside the circle?
          const side = VIEW / scale
          const sx = image.width / 2 - offset.x / scale - side / 2
          const sy = image.height / 2 - offset.y / scale - side / 2
          ctx.fillStyle = '#ffffff' // PNGs with transparency get a white background
          ctx.fillRect(0, 0, OUTPUT, OUTPUT)
          ctx.imageSmoothingQuality = 'high'
          ctx.drawImage(image.element, sx, sy, side, side, 0, 0, OUTPUT, OUTPUT)
          canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not prepare the photo.'))), 'image/jpeg', 0.88)
        }),
    }
  }, [ref, image, scale, offset])

  const onPointerDown = (event) => {
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { x: event.clientX, y: event.clientY, start: offset }
  }
  const onPointerMove = (event) => {
    if (!drag.current) return
    const { x, y, start } = drag.current
    setOffset(clamp({ x: start.x + event.clientX - x, y: start.y + event.clientY - y }))
  }
  const onPointerUp = () => {
    drag.current = null
  }
  const onWheel = (event) => setZoomClamped(zoom - event.deltaY * 0.0015)
  const onKeyDown = (event) => {
    const step = 10
    const moves = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }
    if (moves[event.key]) {
      event.preventDefault()
      const [dx, dy] = moves[event.key]
      setOffset((o) => clamp({ x: o.x + dx, y: o.y + dy }))
    }
  }

  return (
    <div className="flex flex-col items-center">
      <div
        role="application"
        aria-label="Photo position. Drag, or use the arrow keys, to move the photo."
        tabIndex={0}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onWheel={onWheel}
        onKeyDown={onKeyDown}
        className="relative cursor-grab touch-none overflow-hidden rounded-3xl bg-ink select-none focus-visible:ring-2 focus-visible:ring-ocean focus-visible:ring-offset-2 focus-visible:outline-none active:cursor-grabbing"
        style={{ width: VIEW + 40, height: VIEW + 40 }}
      >
        <img
          src={image.url}
          alt=""
          draggable={false}
          className="pointer-events-none absolute top-1/2 left-1/2 max-w-none"
          style={{
            width: shownW,
            height: shownH,
            transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`,
          }}
        />
        {/* dim everything outside the circle */}
        <div
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-white shadow-[0_0_0_999px_rgb(15_27_45/0.55)]"
          style={{ width: VIEW, height: VIEW }}
        />
      </div>

      <div className="mt-5 flex w-full max-w-xs items-center gap-3">
        <button type="button" onClick={() => setZoomClamped(zoom - 0.25)} className="grid size-11 shrink-0 place-items-center rounded-full text-navy hover:bg-accent" aria-label="Zoom out">
          <Minus className="size-5" aria-hidden />
        </button>
        <input
          type="range"
          min={1}
          max={MAX_ZOOM}
          step={0.01}
          value={zoom}
          onChange={(e) => setZoomClamped(Number(e.target.value))}
          aria-label="Zoom"
          className="h-11 flex-1 accent-ocean"
        />
        <button type="button" onClick={() => setZoomClamped(zoom + 0.25)} className="grid size-11 shrink-0 place-items-center rounded-full text-navy hover:bg-accent" aria-label="Zoom in">
          <Plus className="size-5" aria-hidden />
        </button>
      </div>
    </div>
  )
}
