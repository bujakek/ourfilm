import 'client-only'

/**
 * Small, privacy-bounded product health telemetry.
 *
 * PostHog answers whether the QR, camera and upload path worked. Raw console
 * output, user input, photo bytes and complete URLs do not belong there.
 */

export const POSTHOG_INGEST_PATH = '/ingest'
export const POSTHOG_UI_HOST = 'https://eu.posthog.com'

type CameraState = 'open' | 'closed'
type AttemptProperties = {
  event_id: string
  capture_id: string
  attempt_id: string
  attempt: number
}
type UploadIssueStage = 'prepare' | 'reserve' | 'upload' | 'commit'
type StoreStage =
  'missing' | 'open' | 'open_timeout' | 'blocked' | 'put' | 'list' | 'remove'

export type TelemetryEventProperties = {
  /** One page, sent by hand on every route change rather than by the SDK's
   *  own `capture_pageview`, so a pageview buffered before PostHog attaches
   *  still names the page it was, and so it never carries a title (see
   *  `sanitizeEvent`). The URL is origin plus path: no query, no fragment. */
  $pageview: { $current_url: string; $pathname: string }
  guest_page_viewed: {
    event_id: string
    joined: boolean
    camera: CameraState
    gallery?: 'open' | 'locked'
    frames?: number
    shots_remaining?: number
    /** How big the developed album is, where one is on screen. `frames` is
     *  this guest's own strip and is a different number. */
    photos?: number
  }
  guest_join_refused: { event_id: string; reason: string }
  camera_opened: {
    event_id: string
    shots_remaining: number
    outstanding: number
  }
  shutter_pressed: {
    event_id: string
    capture_id: string
    shots_remaining: number
    outstanding: number
    away_ms: number | null
    input_bytes: number
    heic: boolean
  }
  /** "Choose photos" tapped in the after-event window. The denominator for
   *  the gallery picker, as `camera_opened` is for the OS camera. */
  upload_picker_opened: { event_id: string; frames_left: number }
  /** One selection came back from the picker. `accepted` is false when it
   *  held more photos than frames left and nothing was queued. Opened minus
   *  chosen is pickers closed without a selection. */
  photos_chosen: {
    event_id: string
    count: number
    frames_left: number
    accepted: boolean
  }
  /** One picked photo entered the queue: the gallery counterpart of
   *  `shutter_pressed`, carrying the capture id every later upload event
   *  uses. Kept separate so picks never count as camera shutter presses. */
  photo_chosen: {
    event_id: string
    capture_id: string
    input_bytes: number
    heic: boolean
  }
  capture_preparation_slow: {
    event_id: string
    capture_id: string
    ms: number
    heic: boolean
    input_bytes: number
    bytes: number
    width: number
    height: number
  }
  upload_confirmed: {
    event_id: string
    capture_id: string
    shots_remaining: number
    elapsed_ms: number | null
  }
  upload_issue: {
    event_id: string
    capture_id: string
    stage: UploadIssueStage
    failure: string
    attempts: number
    terminal: boolean
    /** The run it happened in; absent for a compression failure, which
     *  belongs to no attempt. Issues are deduplicated per capture, stage and
     *  class, so a repeat on a later attempt carries the first one's id. */
    attempt_id?: string
    /** Prepare failures only: which browser API threw, whether the row was
     *  still the raw camera file, and how big it claimed to be. */
    step?: 'decode' | 'encode'
    raw?: boolean
    blob_size?: number
  }
  // The stretch between the renders landing and the row going `ready`, one
  // event per step, per attempt. `attempt_id` is minted per run of the queue's
  // capture loop and sent to the commit action, so the server's
  // `commit_shot_received` / `commit_shot_finished` join on it; `attempt`
  // is the budget count, which a refund can repeat.
  //
  // All urgent, unlike the routine funnel. The question these answer is
  // "where did this photo stop", and the ending that matters is a tab that
  // dies a second later — which takes a batched event with it.
  upload_renders_uploaded: AttemptProperties & {
    upload_ms: number
    bytes: number
    /** Fewer than three when a retry found the rest already in Storage. */
    renders_sent: number
  }
  /**
   * A retry found part of the capture already done and skipped it:
   * `committed` (the commit had gone through; nothing sent), `commit` (all
   * renders in Storage) or `upload` with some renders present.
   */
  upload_resumed: AttemptProperties & {
    resume: 'committed' | 'commit' | 'upload'
    renders_present: number | null
  }
  upload_commit_started: AttemptProperties
  upload_commit_finished: AttemptProperties & {
    outcome: 'committed' | 'refused' | 'failed'
    failure: string | null
    /** The server's refusal code: `no_session`, `not_matched`, … */
    refusal: string | null
    /** The failure looked like the request never arrived. */
    unsent: boolean
    commit_ms: number
  }
  /** A teardown (`stop()` on unmount) ended the attempt at `stage`. */
  upload_attempt_interrupted: AttemptProperties & { stage: UploadIssueStage }
  /** The page was hidden or unloaded with this attempt still running. */
  upload_backgrounded: AttemptProperties & {
    stage: UploadIssueStage
    via: 'visibilitychange' | 'pagehide'
  }
  upload_restored: {
    event_id: string
    capture_id: string
    age_ms: number
  }
  upload_discarded: {
    event_id: string
    capture_id: string
    reason: 'expired' | 'exhausted' | 'empty' | 'unreadable'
    age_ms: number
  }
  upload_store_unavailable: {
    event_id: string | null
    stage: StoreStage
    error: string
  }
  client_error: {
    boundary: 'page' | 'root'
    error_name: string
    digest: string | null
    route: string | null
    stack: string | null
  }

  // The host's side. Cookieless persistence means there is no person to join
  // a funnel on, so each of these carries the correlation key its own funnel
  // is keyed by: `creation_key` for the four onboarding screens (the draft's
  // own random uuid, minted before any row exists) and `event_id` afterwards.
  //
  // Everything here is best effort in a way the guest events are not: PostHog
  // loads on idle, and a screen that navigates immediately — to Stripe, to a
  // fresh event — can leave before the buffer flushes. Every outcome that has
  // to be counted exactly is reported by the server instead.

  /** One of the four questions answered. The denominator for the next. */
  onboarding_step_completed: {
    creation_key: string
    step: OnboardingStep
    index: number
  }
  /** Free or unlimited, at the one moment a host is thinking about how many
   *  people are coming. `payments_enabled` is false where the paid tile reads
   *  "Hamarosan" rather than a price. */
  onboarding_plan_chosen: {
    creation_key: string
    plan: string
    payments_enabled: boolean
  }
  /** The last screen's CTA, and what came back. `auth_required` is the
   *  ordinary path — the account is asked for here — not a failure. */
  onboarding_create_attempted: {
    creation_key: string
    plan: string
    outcome: 'created' | 'auth_required' | 'stale_end' | 'error'
    source: 'flow' | 'magic_link'
  }
  /** The dedicated save screen, after the server confirmed auth is required. */
  onboarding_save_viewed: {
    creation_key: string
    plan: 'free' | 'full'
  }
  draft_restored: { creation_key: string; step: number; age_ms: number | null }
  draft_discarded: { creation_key: string; step: number }
  /**
   * A magic link came back to a browser with no draft in it.
   *
   * The create flow's one unrecoverable failure: the answers live in the
   * `localStorage` of the browser that gave them, so a host who fills the form
   * on a phone and opens the mail on a laptop loses the event entirely. It
   * looks like an ordinary "not found" screen and has never been counted.
   */
  draft_missing_on_complete: { reason: 'no_draft' | 'not_pending' }

  /** The album link left the device — or failed to. Nothing reaches a guest
   *  before this happens, so a zero-participant event starts here. */
  invite_shared: {
    event_id: string
    surface: 'guest' | 'host'
    method: 'share_sheet' | 'clipboard' | 'unavailable'
  }
  /** The free cap, seen by the person who can act on it: one seat from it
   *  (`near`) or at it (`full`). `full` is kept beside `state` so older
   *  insights keep reading. */
  quota_banner_viewed: {
    event_id: string
    participant_count: number
    participant_limit: number
    full: boolean
    state: 'near' | 'full'
  }
  quota_upgrade_clicked: { event_id: string; full: boolean }
  photo_moderated: { event_id: string; hidden: boolean }
  /** The Album button, and which path the endpoint sent it down. A small
   *  album is zipped right here in the browser; a large one is prepared
   *  elsewhere, and the server reports what happened to it. */
  album_export_requested: {
    event_id: string
    photo_count: number
    mode: 'browser' | 'prepared' | 'unknown'
  }
  /** The browser finished its own ZIP and handed it to the save dialog.
   *  `missing_count` is the same number the server's export reports: photos
   *  the archive is short of, named in a note inside it. */
  album_export_browser_finished: {
    event_id: string
    photo_count: number
    missing_count: number
    elapsed_ms: number
  }
  /** The browser ZIP did not reach the save dialog. A blob that fails to save
   *  on a phone is otherwise invisible — the host just has no file. */
  album_export_browser_failed: {
    event_id: string
    photo_count: number
    stage: 'manifest' | 'fetch' | 'zip' | 'save'
    error_class: string
  }
  /** Somebody is looking at the developed album — the payoff of the whole
   *  format, and until now unmeasured. */
  gallery_photo_opened: { event_id: string; index: number; photos: number }
  /** A render would not load. URLs are public and never expire, so this is a
   *  missing object or a network failure, never a stale signature — a
   *  non-zero rate on a developed album is a bug, not a tab left open. */
  gallery_image_failed: { event_id: string; surface: 'grid' | 'lightbox' }
  /** The guest-to-host loop, and the only growth mechanism in the product. */
  create_own_album_clicked: { event_id: string | null }

  /**
   * A host committed to one of the two ways in, and from which screen.
   *
   * Onboarding supplies its draft key so starts can join to event_created.
   * Ordinary login has no draft and reports only the method. The server's
   * `sign_in_settled`: a `google` start with no settle is somebody who
   * reached Google's consent screen and turned back, which is the only part
   * of this path neither end can see on its own. No email address, ever.
   */
  sign_in_started: {
    method: 'google' | 'email'
    surface: 'login' | 'onboarding'
    creation_key?: string
  }
  /** …and the hand-off never began: the provider SDK refused, or the network
   *  did. Reported because the alternative reading of a missing settle —
   *  a host who changed their mind — is a different problem with a different
   *  fix, and only this tells them apart. */
  sign_in_blocked: {
    method: 'google' | 'email'
    surface: 'login' | 'onboarding'
    creation_key?: string
  }
}

/** The four questions, in the order they are asked. */
export type OnboardingStep = 'name' | 'end' | 'reveal' | 'guests'

export type TelemetryEvent = keyof TelemetryEventProperties
export type TelemetryProperties = Record<
  string,
  string | number | boolean | null | undefined
>

/** The one PostHog method needed by this module. */
export type TelemetryClient = {
  capture(
    event: string,
    properties?: Record<string, unknown>,
    options?: { send_instantly?: boolean },
  ): unknown
}

type BufferedEvent = {
  event: TelemetryEvent
  properties: TelemetryProperties
  urgent: boolean
}

/** A page without a configured or loadable client must stay bounded. */
const MAX_BUFFERED = 50

let client: TelemetryClient | null = null
let buffered: BufferedEvent[] = []
let lastPageview: string | null = null

export function telemetryKey(): string | null {
  // Referenced literally: Next inlines `NEXT_PUBLIC_*` only when the whole
  // expression is spelled out.
  return process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN || null
}

export function telemetryEnvironment(): string {
  return (
    process.env.NEXT_PUBLIC_OURFILM_ENV || process.env.NODE_ENV || 'unknown'
  )
}

function send(next: TelemetryClient, entry: BufferedEvent) {
  if (entry.urgent) {
    next.capture(entry.event, entry.properties, { send_instantly: true })
  } else {
    next.capture(entry.event, entry.properties)
  }
}

/**
 * Routine funnel events use PostHog's batching. Only rare failures that may be
 * followed by a tab closing are sent immediately.
 */
export function track<Event extends TelemetryEvent>(
  event: Event,
  properties: TelemetryEventProperties[Event],
  options: { urgent?: boolean } = {},
) {
  const entry: BufferedEvent = {
    event,
    properties: {
      ...properties,
      environment: telemetryEnvironment(),
      online: typeof navigator === 'undefined' ? null : navigator.onLine,
      visible:
        typeof document === 'undefined'
          ? null
          : document.visibilityState === 'visible',
    },
    urgent: options.urgent === true,
  }

  if (client) {
    send(client, entry)
    return
  }
  if (buffered.length >= MAX_BUFFERED) return
  buffered.push(entry)
}

/** Hand over the loaded client and flush events captured during idle loading. */
export function attachTelemetry(next: TelemetryClient) {
  client = next
  const pending = buffered
  buffered = []
  for (const entry of pending) send(next, entry)
}

export function telemetryIsAttached() {
  return client !== null
}

/** Routes whose pageview would be the only thing PostHog hears from them. A
 *  magic-link credential sits in `/auth/callback`'s query until the exchange
 *  redirects, and the loader does not initialize there at all. */
const NO_PAGEVIEW_PATHS = new Set(['/auth/callback'])

/**
 * Record one pageview for the page at `location`. A repeat of the path just
 * recorded is dropped, which is what keeps a Strict Mode double effect or a
 * re-render from counting a page twice; a real visit back to the same page
 * always arrives after a different one.
 */
export function trackPageview(location: { origin: string; pathname: string }) {
  const { origin, pathname } = location
  if (NO_PAGEVIEW_PATHS.has(pathname) || pathname === lastPageview) return
  lastPageview = pathname
  track('$pageview', {
    $current_url: `${origin}${pathname}`,
    $pathname: pathname,
  })
}

const SLUG_SEGMENTS = [
  /(\/e\/)[^/?#\s]+/g,
  /(\/host\/events\/)(?!new(?=[/?#\s]|$))[^/?#\s]+/g,
]

export function maskSlugs(value: string): string {
  return SLUG_SEGMENTS.reduce(
    (masked, pattern) => masked.replace(pattern, '$1[slug]'),
    value,
  )
}

const URL_PROPERTIES = new Set([
  '$current_url',
  '$pathname',
  '$referrer',
  '$initial_current_url',
  '$initial_pathname',
  '$initial_referrer',
  'current_url',
  'pathname',
  'referrer',
  'url',
])

/** Complete query strings are unnecessary and can contain magic-link tokens. */
export function stripQueryAndHash(value: string): string {
  const query = value.indexOf('?')
  const hash = value.indexOf('#')
  const cuts = [query, hash].filter((index) => index >= 0)
  return cuts.length === 0 ? value : value.slice(0, Math.min(...cuts))
}

function sanitizeString(key: string, value: string): string {
  const masked = maskSlugs(value)
  return URL_PROPERTIES.has(key) ? stripQueryAndHash(masked) : masked
}

/**
 * Sanitize every event property, including PostHog's nested initial-property
 * objects. URL-like properties lose their entire query and fragment.
 */
export function sanitizeProperties<T extends Record<string, unknown>>(
  properties: T,
): T {
  const out: Record<string, unknown> = { ...properties }
  for (const [key, value] of Object.entries(out)) {
    if (typeof value === 'string') out[key] = sanitizeString(key, value)
    else if (value && typeof value === 'object' && !Array.isArray(value)) {
      out[key] = sanitizeProperties(value as Record<string, unknown>)
    }
  }
  if (typeof out.title === 'string' && onSlugRoute(out)) {
    out.title = MASKED_TITLE
  }
  return out as T
}

export const MASKED_TITLE = '[event] — OurFilm'

function onSlugRoute(properties: Record<string, unknown>): boolean {
  return ['$current_url', '$pathname'].some((key) => {
    const value = properties[key]
    return (
      typeof value === 'string' &&
      (value.includes('/e/[slug]') || value.includes('/host/events/[slug]'))
    )
  })
}

type BeforeSendEvent = {
  event: string
  properties?: Record<string, unknown>
}

/** `sanitize_properties` is deprecated in posthog-js; sanitize whole events. */
export function sanitizeEvent<Event extends BeforeSendEvent>(
  event: Event | null,
): Event | null {
  if (!event?.properties) return event
  const properties = sanitizeProperties(event.properties)
  // posthog-js stamps `$pageview` with `document.title` at send time, not at
  // the moment of the view. A pageview buffered before attach, or captured
  // before the router updated the title, would carry the wrong page's title,
  // and on a host page that title is the event's name. The path says which
  // page it was; the title is dropped rather than trusted.
  if (event.event === '$pageview') delete properties.title
  return { ...event, properties }
}

function safeErrorName(error: Error): string {
  const value = error.name.slice(0, 80)
  return /^(?:Error|[a-zA-Z][a-zA-Z0-9_.:-]*(?:Error|Exception))$/.test(value)
    ? value
    : 'UnknownError'
}

function safeDiagnosticToken(value: string, maxLength: number): string | null {
  const safe = value.replace(/[^a-zA-Z0-9_.:-]/g, '_').slice(0, maxLength)
  return safe || null
}

/** Preserve code locations but redact the error message and URL queries. */
export function safeErrorStack(error: Error): string | null {
  if (!error.stack) return null
  const safeLines = error.stack
    .split('\n')
    .slice(1)
    // Chrome/Firefox use `at …`; Safari uses `function@url`. Discard any
    // continuation text so a multi-line error message cannot hitch a ride.
    .filter((line) => /^\s*at\s/.test(line) || /@(?:https?:\/\/|\/)/.test(line))
    .slice(0, 20)
    .map((line) =>
      line.replace(/https?:\/\/[^\s)]+/g, (url) =>
        stripQueryAndHash(maskSlugs(url)),
      ),
    )
  return [`${safeErrorName(error)}: [redacted]`, ...safeLines]
    .join('\n')
    .slice(0, 8_000)
}

export function trackClientError(
  error: Error & { digest?: string },
  boundary: 'page' | 'root',
) {
  track(
    'client_error',
    {
      boundary,
      error_name: safeErrorName(error),
      digest: error.digest ? safeDiagnosticToken(error.digest, 160) : null,
      route:
        typeof window === 'undefined'
          ? null
          : maskSlugs(window.location.pathname),
      stack: safeErrorStack(error),
    },
    { urgent: true },
  )
}

/** The deliberately narrow PostHog browser configuration. */
export function telemetryConfig() {
  return {
    api_host: POSTHOG_INGEST_PATH,
    ui_host: POSTHOG_UI_HOST,
    cookieless_mode: 'always' as const,
    persistence: 'memory' as const,
    person_profiles: 'never' as const,
    disable_session_recording: true,
    disable_surveys: true,
    disable_web_experiments: true,
    disable_external_dependency_loading: true,
    autocapture: false,
    capture_heatmaps: false,
    capture_dead_clicks: false,
    capture_exceptions: false,
    capture_performance: false,
    capture_pageview: false,
    capture_pageleave: false,
    disable_capture_url_hashes: true,
    save_campaign_params: false,
    save_referrer: false,
    advanced_disable_flags: true,
    logs: { captureConsoleLogs: false },
    before_send: sanitizeEvent,
  }
}

export function __resetTelemetryForTests() {
  client = null
  buffered = []
  lastPageview = null
}
