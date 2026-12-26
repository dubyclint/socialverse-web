priority 1: stronger calls

I want the call strong, in very very low network and not unsteady,  voice  not unsteady or shaky , not disconnect by poor network, it should be as if local network calls and persistent.

To build rock-solid, persistent voice calls in a Nuxt / Vue + Capacitor (Android, iOS, PWA) project that survive poor networks—especially in regions like Nigeria where mobile data can fluctuate or drop intermittently—you should avoid raw peer-to-peer WebRTC and use a global SFU (Selective Forwarding Unit) SDK paired with native background call plugins. Choose the best free and cheapest, cost effective yet 100% efficient.
I would choose LiveKit (or Agora for maximum edge resilience) combined with Capacitor CallKit / ConnectionService plugins.


1. Choose a Resilient Real-Time Audio Engine

Standard WebRTC breaks down on 2G/3G or unstable 4G because it struggles with packet loss and IP switching (e.g., walking from Wi-Fi to mobile data). Use a managed SFU with adaptive codecs:
• LiveKit (Recommended): Open-source core with a generous cloud tier. It uses the Opus codec with RED (Redundant Audio Data) and DTX (Discontinuous Transmission), meaning voice stays clear even with 20–40% packet loss. It also handles seamless ICE restarts when a user's network switches or drops briefly.


2. Configure Audio for Ultra-Low Bandwidth

In your WebRTC/SDK audio track settings, strip out everything that wastes bandwidth:
• Disable video tracks completely during voice-only calls.
• Lower the Opus bitrate: Force Opus to 12 kbps – 16 kbps (mono, 16kHz–24kHz). Standard calls use 32–64 kbps; dropping to 12 kbps makes voice sound like a clear GSM phone call while using almost zero data.
• Enable Forward Error Correction (FEC) and RED: Ensure fec: true and red: true are active in your SDK's audio publish options so lost packets are reconstructed automatically.


3. Keep Calls Alive in the Background (Capacitor Native Layer)

A PWA or standard Capacitor WebView will be killed or suspended by Android/iOS within seconds of locking the screen or switching apps, which disconnects the call. You must bridge into native OS telephony APIs:
• iOS (CallKit & PushKit): Use a Capacitor CallKit plugin (such as @capgo/capacitor-callkit-voip or capacitor-plugin-callkit) so iOS treats your web audio session as a high-priority native phone call that never sleeps.
• Android (Foreground Service & ConnectionService): Run a Foreground Service with a persistent notification and request WAKE_LOCK + FOREGROUND_SERVICE_MICROPHONE permissions so Android doesn't throttle the WebView's network or mic when minimized.
• Native WebRTC Option: If the WebView still drops audio on low-end Android devices, use a native Capacitor wrapper for LiveKit/Agora rather than the browser JS SDK inside the WebView.


4. Make Reconnection "Persistent" (Never Drop the UI)

When a user enters an elevator or dead zone for 10–15 seconds, default WebRTC disconnects the call. Change your state machine:
• Extend ICE disconnect timeouts: Configure your signaling server/SDK to wait 30–60 seconds before ending a room when a peer goes silent.
• Show a "Reconnecting..." state instead of hanging up: Keep the call UI open, play a subtle comfort tone, and let the SDK automatically execute an ICE restart the millisecond data returns.
• Handle network transitions explicitly: Listen to @capacitor/network (networkStatusChange). The instant connected flips back to true or switches from wifi to cellular, immediately trigger reconnect() on your audio client instead of waiting for a socket timeout.

5. Use TURN over TCP / TLS (Port 443)
Many mobile carriers block standard UDP ports or drop UDP packets aggressively during congestion. Configure your ICE servers to include TURN over TLS on Port 443 so voice packets disguise themselves as regular HTTPS traffic and punch through strict carrier NATs.


Quick Architecture Summary

Layer	Tool / Setting	Why It Prevents Drops
Media Server
	LiveKit Cloud or Agora	Edge routing + packet loss recovery (RED/FEC)
Audio Codec
	Opus @ 12–16 kbps, Mono	Works on weak 2G/3G (~1.5 KB/sec)
Transport
	TURN over TLS (Port 443)	Bypasses carrier UDP throttling/blocks
Native OS
	CallKit (iOS) + Foreground Service (Android)	Prevents OS from killing background WebView.


Network Hook
	@capacitor/network listener	Instant ICE restart on Wi-Fi ↔ Mobile switch

Improve all Nuxt composable code and Capacitor config.
So can we use a fallback logic. Livekit cloud is used but if free exhausted we fallback automatically to  what viorp is using now ( WebRTC or any other services viorp is on now ).  

implement an automatic fallback architecture in Nuxt/Vue using the Adapter Pattern, allowing your app to seamlessly drop from LiveKit Cloud to current existing call set up or (WebRTC setup) whenever free minutes run out or LiveKit fails to connect.

1. Caller initiates a call → Hits your backend endpoint (/api/calls/start).
2. Backend checks LiveKit status:
	• Attempts to generate a LiveKit token / check usage quota (or catches HTTP 429 / 402 quota-exceeded errors from LiveKit).
	• If healthy & within quota: Returns { provider: 'livekit', token, url }.
	• If quota exhausted or unreachable: Returns { provider: 'webrtc', iceServers }.

3. Signaling payload broadcasts the chosen provider to the receiver via your existing WebSocket/Push notification.
4. Both clients load the matching adapter and connect.
5. Mid-call / connection failure fallback: If the client fails to connect to LiveKit within 4–5 seconds (timeout or quota rejection), it automatically signals a fallback switch (switch_provider: 'webrtc') to the other peer and reconnects using your existing WebRTC code.


2. Nuxt Composable Architecture (Adapter Pattern)

Create a unified call interface (useCallEngine.ts) so your Vue UI components don't care whether LiveKit or your legacy WebRTC is running underneath:

// composables/useCallEngine.ts
export interface CallAdapter {
  connect(config: any): Promise<void>
  disconnect(): Promise<void>
  toggleMute(muted: boolean): void
  onStateChange(cb: (state: 'connecting' | 'connected' | 'reconnecting' | 'disconnected') => void): void
}

export function useCallEngine() {
  const activeProvider = ref<'livekit' | 'webrtc'>('livekit')
  let adapter: CallAdapter | null = null

  async function startCall(callSession: { provider: 'livekit' | 'webrtc'; payload: any }) {
    activeProvider.value = callSession.provider

    try {
      adapter = callSession.provider === 'livekit'
        ? createLiveKitAdapter()
        : createLegacyWebRTCAdapter() // Your existing Viorp WebRTC logic

      await adapter.connect(callSession.payload)
    } catch (err: any) {
      // Automatic fallback if LiveKit rejects due to quota/network
      if (callSession.provider === 'livekit') {
        console.warn('LiveKit unavailable/exhausted, falling back to legacy WebRTC...')
        activeProvider.value = 'webrtc'
        adapter = createLegacyWebRTCAdapter()
        await adapter.connect(callSession.payload.fallbackWebRTC)
      } else {
        throw err
      }
    }
  }

  return { activeProvider, startCall, disconnect: () => adapter?.disconnect() }
}


3. Making Your Existing WebRTC Fallback Strong Too

When your app falls back to your current WebRTC setup, it will lose LiveKit's built-in SFU packet-loss recovery unless you harden your raw WebRTC config. Apply these three tweaks to your fallback adapter so it still performs well on weak networks:
• Add a dedicated TURN server (e.g., Metered.ca free tier or self-hosted Coturn on Port 443): Without TURN over TLS, raw WebRTC fails behind strict mobile carrier NATs (like MTN/Airtel).

Munge the SDP for low-bitrate Opus: Before sending your WebRTC offer/answer, modify the SDP a=fmtp line for Opus to force low bandwidth and Forward Error Correction:

a=fmtp:111 minptime=10;useinbandfec=1;maxaveragebitrate=16000;stereo=0


Key Rule for Dual-Engine Calls

• Never mix providers on the same call: Both users must use the exact same provider flag passed in the call-invite payload.
• Cache quota status on the backend: Store a quick flag in Redis or memory (e.g., livekit_quota_exhausted = true until the next billing cycle reset) once LiveKit returns a quota error so callers don't experience a 3-second delay waiting for LiveKit to fail on every subsequent call.

Task 2: Update the veep features by;

Adding movies / films, and music video  feature and tab in veep
 Update the top navigation bar on the Veep page (currently showing Veep | Global | Trend | Hood) into a horizontally scrollable tab bar with hidden scrollbars, just like TikTok's top category bar. Make sure nothing else is affected on That page because of the update.

Requirements:
Tab Order: Veep, Trend, Movies & Films, Music Videos, Global, Hood.
Horizontal Scroll + Fade Edge: Make the tab row swipeable horizontally (overflow-x: auto, white-space: nowrap, scrollbar hidden) with a subtle edge fade and optional small right-arrow cue button (>) on the far right when more tabs are off-screen, keeping the three-dots/search icon pinned on the right.
Active Indicator & Snap: Auto-scroll the active tab smoothly into view (scrollIntoView) when clicked or swiped, keeping the bottom active underline aligned under the selected tab.

These new features have each 
Having  2 category 

A. free : here posted film are played and ADs can run on them in between minutes
B.paid : here Verified artists , or  page or business post it film or play then only viorp users on subscription plan, (amount set and adjusted by admin at admin control) can watch it or  veep set fixed price ( veep movie fixed price + margin set by post owner. admin assign min and Max owner can add to fixed price.) so if not subscription viorp user can choose fixed price system to watch as it auto debit form their wallets.  No ads here .
During posting of paid movie owner set when  paid movie automatically goes to free movies section. Min 6months - max 120months , or never. Owner can always reset. 

Find and complete all components needed or missing So every thing needed is created, catalogue, etc. the full analytics Also goes to viorp creators studio 


2.  Veep music / sounds --- : here music videos are watched or streamed . All applied to update 1 should be applied to update 2 too.

So when these movies or music pages are clicked top new or trending or sponsored ones are listed. Note you must study Netflix and YouTube, Spotify merge it  with viorp feed ranking logic and provide the best for movies listing, cataloguing, user liked selection list,  suggestions,etc for my users , consider everything. Be it language, device, gender, location, age ,and other factors. Put search bar for each .

To post here user must be KYC and verified badge. Then find out how copyright confirmation submission is done.
[25/12, 22:27] PECHALL: Update the veep hood features 

To transform Veep Hood into the Movie & Cinema Box and build the Veep Music / Sounds ecosystem, here is the complete system architecture, database schema, monetization logic, feed ranking algorithm, and copyright verification flow ready for your Nuxt/Vue + Capacitor platform.


1. System Architecture & Core Components


A. Movie & Cinema Box (Formerly Veep Hood)

• Free Cinema Box (AVOD - Ad-Supported):
	• Open to all Viorp users.
	• Ad-Insertion Engine: Mid-roll ad cue points stored as timestamps in metadata (e.g., [600, 1800, 3000] seconds). Video player pauses stream, fetches VAST/custom Viorp ad, plays it, logs impression, and resumes.

• Paid Cinema Box (SVOD + TVOD Hybrid):
	• Access Rule 1 (Subscription): Active Viorp Premium subscribers watch immediately with zero ads. Admin controls the global subscription price and creator revenue-share pool from the Admin Control Panel.
	• Access Rule 2 (Pay-Per-View / Fixed Price + Margin): Non-subscribers unlock the title via instant wallet auto-debit (Base Fixed Price set by Admin + Creator Margin bounded by Admin min_margin and max_margin).
	• Auto-Migration Scheduler (Paid → Free): At upload, the creator sets auto_free_date (6 months to 120 months, or NULL for never). A daily cron job moves expired paid titles to the Free Cinema Box, enables mid-roll ads, and notifies followers. Creators can reset or extend this date anytime before expiration.


B. Veep Music / Sounds

• Uses the exact same Free (Ad-Supported) and Paid (Subscription / Wallet Unlock + Auto-Free Timer) architecture.
• Dual-Mode Player (Nuxt/Capacitor):
	• Video Mode: Full HD music video playback.
	• Audio/Stream Mode: Background audio playback with lock-screen media controls (MediaSession API + Capacitor background audio) and minimized floating mini-player across the Viorp app.
• Sound Extraction & Reuse: Verified artists can allow users to sample 15–60 second snippets in short-form Veep posts, linking back to the full paid/free track.

2. Missing Components & Database Schema Blueprint
To make this production-ready, build these missing modules and database tables:
Component / Table	Key Fields & Responsibilities
media_catalog
id, creator_id, type (movie, music_video, audio_track), tier (free, paid), base_price, creator_margin, final_price, auto_free_at (timestamp/null), ad_cue_points (JSON array), language, genre, region_code, age_rating, status (pending_copyright, active, rejected).
media_entitlements
user_id, media_id, access_type (subscription, wallet_purchase), amount_paid, purchased_at, expires_at (e.g., 48-hour rental or lifetime unlock).


	user_id, media_id, list_type (liked, watch_later, playlist, history), progress_seconds, updated_at.
admin_media_config
	subscription_monthly_fee, movie_base_price, movie_min_margin, movie_max_margin, music_base_price, music_min_margin, music_max_margin, platform_commission_percent.
copyright_claims
	media_id, owner_name, isrc_or_isan_code, proof_document_url, audio_fingerprint_hash, attestation_signed_at, review_status.
creator_studio_analytics
	Real-time aggregation of: Watch Time (minutes), Ad Revenue (Free tier), Subscription Pool Payouts, Direct Wallet Unlocks, Drop-off Retention Curve, and Audience Demographics (Age, Gender, Location, Device).


3. Discovery, Cataloguing & Feed Ranking Algorithm

Merging Netflix (visual rows & completion rate), YouTube (CTR & watch time), Spotify (session continuity & mood/genre loops), and Viorp Social Signals:

Page Layout & Cataloguing (Separate for Movies & Music)

1. Top Scoped Search Bar: Instant autocomplete filtering by Title, Artist/Actor, Genre, Language, and Free vs. Paid toggle.
2. Hero Banner (Sponsored & Premiere): Auto-playing muted trailer for Admin-approved Sponsored titles or major Paid Premieres.
3. Horizontal Swimlanes (Netflix/Spotify Style):
	• Trending in [User's Country/Region] (e.g., Trending in Nigeria)
	• New Releases This Week
	• Continue Watching / Listening (synced via progress_seconds)
	• Because You Liked [Title] (collaborative filtering)
	• Top Free Picks (Watch with Ads)
	• Exclusive Cinema / VIP Releases (Paid)
	• Mood & Language Rows (e.g., Afrobeats, Nollywood, Highlife, English, Yoruba, Hausa, Igbo, French)

Viorp Hybrid Ranking Score Formula

Rank items dynamically per user using a weighted score:
\(\text{Score}=(W_{1}\cdot \text{Engagement})+(W_{2}\cdot \text{Affinity})+(W_{3}\cdot \text{Context})+(W_{4}\cdot \text{Freshness})+\text{SponsoredBoost}\)
• Engagement (W₁): Completion rate (watched >70%), replay rate, likes, shares to Viorp feed, and wallet conversion rate.
• Affinity (W₂): Matches user's liked genres, followed artists/actors, and past watch history.
• Context Signals (W₃):
	• Location & Language: Prioritizes local dialect/language and regional hits first.
	• Age & Gender: Filters out restricted age_rating content automatically; weights trends popular within the user's demographic cohort.
	• Device & Network: On low-bandwidth mobile connections or older Android devices, prioritizes titles with optimized adaptive bitrate (HLS/DASH) lower-res streams so playback starts instantly.
• Freshness (W₄): Time-decay boost for uploads within the last 14 days or items that just transitioned from Paid to Free.


Gatekeeping Middleware

Before accessing the upload portal for Movie Box or Veep Music, verify:
1. user.kyc_status === 'verified' (Government ID + Selfie match).
2. user.has_verified_badge === true (Verified Artist, Page, or Business account).

3-Step Copyright Confirmation Submission

1. Automated Fingerprinting (Pre-Publish Check):
	• On upload, extract audio/video hash (via ACRCloud / Audible Magic or open-source Chromaprint) and compare against existing Viorp catalog and global copyright databases to block duplicate uploads immediately.
2. Rights & Metadata Declaration Form:
	• Creator selects ownership type: Original Creator, Licensed Distributor, or Record Label / Studio.
	• Enters industry identifiers if applicable (ISRC for music, ISAN/IMDb for films) and uploads distribution license/agreement PDFs for Paid-tier content.

1. Legally Binding Digital Attestation & Escrow Hold:
	• Creator signs a digital indemnity checkbox confirming they hold 100% commercial streaming rights and accept liability for DMCA/copyright strikes.
	• Payout Protection: Wallet earnings from Paid movies/music are held in a 7-to-14-day clearing escrow before withdrawal to protect Viorp in case a third-party copyright dispute is filed shortly after release.

- add movie and music feature control , even it's posting at admin  control dashboard at behaviour and compliance.


5. Viorp Creators Studio Analytics Additions

Add a dedicated movie/Cinema, & Music Analytics tab inside Viorp Creators Studio featuring:
 earnings/Revenue Split Card: Separate counters for Direct Wallet Purchases( the % share is set by admin)

 Subscription Watch-Time Share( create the industry standard and allow admin to set it adjust the share % too at control dashboard)

   (Free-Tier Ad Revenue obeys ad earning system already on viorp)
• Auto-Free Countdown Widget: Shows remaining days until a Paid title flips to Free, with a one-click "Extend / Reset Paid Period" modal.
• Audience Retention Graph: Second-by-second drop-off chart showing exactly where viewers pause, skip ads, or exit.
• Demographic & Device Breakdown: Pie/bar charts for viewer Country/State, Age bracket, Gender, and Device type (Android, iOS, Web).

Industry standard Provide all missing not mentioned. Implement 

Database migrations & backend API endpoints (wallet auto-debit, subscription check, and auto-free cron job)Nuxt/Vue UI components (Netflix/Spotify-style catalog swimlanes, scoped search, and dual video/audio player)Admin Control Panel & Creator Studio pricing sliders and copyright review dashboard.
 Since earnings will come Don't forget to add list option of adding movie and music transaction on wallet history and  statement
 Remember be best  in resources efficiency, egress, bucket to cloud, caching, rate limiting , scaling and fallback , fast seamless page/ post loading and every efficient practice. make sure all user settings for this feature is available to users.

task 3 : update/ upgrade Chat message feature going E2EE compliant.

You are to implement true end-to-end encryption (E2EE) in VIORP for:
1. 1-to-1 chat messages
2. Group chat messages  
3. Media in chat (images, video, voice notes, files)
4. 1-to-1 and group audio/video calls using LiveKit

IMPORTANT RULES - DO NOT BREAK THESE:
- Do NOT invent your own cryptography.
- Do NOT generate or store private keys or message/call keys on the server.
- The server must NEVER be able to read message content, media content, or listen to calls. It only stores and relays ciphertext.
- Do NOT use a shared server key for E2EE. That is not true E2EE.
- First, AUDIT the current codebase and report: tech stack, current chat implementation, current media upload flow, current LiveKit implementation, and where user keys are stored now. Do NOT write code until you give me this audit and a plan.
- Wait for my approval after the plan before implementing.

ARCHITECTURE TO FOLLOW:

A. Identity Keys
- On registration / first login, each device generates its own identity key pair on-device.
- Private key stays in secure device storage only (Keychain/Keystore/SecureStore).
- Public key + device ID is uploaded to server.
- Support multiple devices per user. Each device has its own keys.

B. Chat Messages
- Use Signal Protocol (libsignal) for 1-to-1 chats if available for our stack. If not available, propose MLS or Olm/Megolm and explain why before coding.
- Use Double Ratchet / Sender Keys for group chats, with key rotation when a member leaves.
- Server stores only: sender device ID, recipient device ID, ciphertext, timestamp. No plaintext.

C. Media in Chat
- For each image/video/voice note/file: generate a random AES-256-GCM key + IV on sender device.
- Encrypt the file on device BEFORE upload.
- Upload only encrypted file to storage (S3/Cloudinary/etc).
- Encrypt the media key for each recipient device using the chat E2EE session, and send it inside the encrypted message.
- Receiver downloads ciphertext, decrypts key, then decrypts file locally.
- Thumbnails must also be encrypted. No plaintext preview on server.

D. LiveKit Calls
- LiveKit is only for media transport. Use LiveKit E2EE: ExternalE2EEKeyProvider / BaseKeyProvider, setE2EEEnabled(true) BEFORE publishing tracks.
- For each call, caller device generates a fresh random 32-byte call key.
- Caller encrypts that call key separately for each participant's public key / E2EE session and sends it via our existing encrypted signaling channel. NEVER send the raw call key to the server or in the LiveKit token.
- Receiver decrypts call key on device, then passes it to LiveKit SDK.
- When a participant leaves a group call, rotate to a new call key for remaining participants.
- Disable server-side recording, transcription, and egress for E2EE calls. They will not work.

E. Key Backup & Recovery
- Explain the trade-off to me first. Do NOT silently backup private keys to server in plaintext.
- Propose an encrypted backup with user PIN/password like Messenger Labyrinth, as a separate phase.

DELIVERABLES:
1. Audit report
2. Implementation plan with libraries you will use and why
3. Database schema changes (only for public keys, device IDs, ciphertext)
4. Code changes phase by phase: Phase 1 Identity Keys, Phase 2 Chat, Phase 3 Media, Phase 4 Calls. Stop after each phase for me to test.
5. Tests proving server cannot decrypt: show database/storage contains only ciphertext, and a call with wrong key fails to decrypt.

If any part is impossible with our current stack find the best solution, also tell me. Do not fake E2EE with base64, XOR, or server-side AES. Critical Reminder:  Audit  Delivery:
	audit first, prohibit custom crypto, and prove ciphertext-only storage via tests prevents shortcuts. Do not let them skip Step 5 (the automated/manual verification tests proving the database holds only ciphertext and LiveKit fails to decrypt with a mismatched key).

Technical Execution Priorities

1. Protect Payment & Moderation Compliance Alongside E2EE:
	• Keep your E2EE strictly scoped to private 1-to-1 chats, private group chats, and private LiveKit calls—just as your spec outlines.
	• Keep public feeds, public "Veep" short videos, public livestreams, and marketplace/escrow dispute logs unencrypted on the server so your admin governance dashboard and automated moderation can still detect fraud, copyright violations, and abuse 

2. Add a "Report Message" Decryption Flow: In true E2EE (like WhatsApp), when a user reports an abusive message or fraudulent P2P chat, the reporting user's device decrypts and forwards the last 5 messages to your admin dashboard. Have your engineering team include this in Phase 2 so your administrative governance dashboard remains effective without breaking E2EE.
3. Multi-Device Sync Friction: Signal Protocol (libsignal) + Sender Keys across Web, Android, and iOS requires careful state management when a user logs into a new device. Plan to ship your Phase E (PIN/Password Encrypted Key Backup) right after Phase 4 so emerging-market users who frequently switch or lose phones do not permanently lose access to their accounts or chat history.
	
