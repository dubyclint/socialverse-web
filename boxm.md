fix these :
problem & Task 1: The iPhone browser Safari always show error 500 when page is refreshing or network, or screen drag down refresh is dragged down.  The checkbox for accepting terms and condition on signup page need to be visible and we'll styled to be easily identified not background colour making it not visible. note Chrome browser, kiwi browser and other browsers on Windows and Android are good the problem is on iOS or iOS browser 
phone browser Safari.

problem & task 2: When it comes to user country decision: use/apply the user KYC country first ,then the device location, if no KYC then device location, then other parameters deem fit. ( No VPN location here , never allow VPN on this device/user location. device root location is used automatically since it's listed to be for app function on .aab and accepted on download or user is asked to allowed use of device location to continue. On no account is this bypassed.

problem & Task 3: Critical :To prevent millions of concurrent users and heavy multi-megabyte media uploads from crashing my  servers, you must decouple heavy file transfers from your application servers using Direct-to-Object-Storage uploads (Presigned URLs), place a distributed CDN at the edge, and scale your stateless backend horizontally behind an API Gateway and message queues.
If your Node/PHP/Python backend directly receives megabytes of user uploads or serves media files to millions of users, the server's RAM and event loop will saturate and crash within seconds.

1. Handling Heavy Media Loads (Preventing Server Crashes)

Never let multi-megabyte posts (images, videos, voice notes) pass through your core application servers.

• Direct-to-Storage Uploads (Presigned URLs): When a user creates a post with heavy media, your backend only generates a lightweight, temporary Presigned URL (a few bytes of text). The Nuxt/Capacitor client then uploads the multi-MB file directly to an object store like Amazon S3, Cloudflare R2, or Google Cloud Storage. Your API servers never touch the heavy payload.
• Client-Side Compression & Chunking: Before uploading from mobile devices (especially on Nigerian mobile networks), compress images/videos on the client side using WebAssembly/Canvas or native Capacitor plugins. For large files, use Multipart/Chunked Uploads so if a user's connection blips at 80%, it resumes from 80% rather than restarting from zero.
• Edge CDN Caching: Serve all uploaded posts through a Content Delivery Network (Cloudflare, AWS CloudFront, or Fastly). Millions of users requesting a viral post will hit the CDN's edge servers instead of your origin infrastructure.


2. Absorbing Millions of Concurrent Requests

To survive massive traffic spikes without downtime, your backend must never hold state in memory.
• Stateless Horizontal Auto-Scaling: Run your backend services in containers (Docker orchestrated by Kubernetes, AWS ECS, or Cloud Run) behind a Load Balancer. When CPU or traffic spikes, the system automatically spins up dozens of identical server instances and distributes traffic across them.
• Asynchronous Processing via Message Queues: Any task that does not need to finish in milliseconds—such as transcoding video, resizing images, sending push notifications, or updating follower feeds—must be pushed to a message broker (Apache Kafka, RabbitMQ, or Redis Streams). Background workers process these queues at a steady, safe pace so traffic bursts never overwhelm your database.


3. Database & Caching Resilience (Eliminating Bottlenecks)

At millions of users, the database is almost always the first component to crash.
• In-Memory Caching Layer: Place Redis or DragonflyDB in front of your primary database. Serve hot feeds, user sessions, and active call states directly from RAM in under a millisecond.
• Read Replicas & Sharding: Separate your database traffic so one primary node handles writes (POST requests) while multiple Read Replicas handle feeds and timelines (GET requests).
• Connection Pooling: Use a connection pooler like PgBouncer (for PostgreSQL) or ProxySQL so millions of incoming requests reuse a fixed number of database connections instead of crashing the database with too many open sockets.


4. Traffic Protection & Graceful Degradation

• API Gateway & Rate Limiting: Put an API Gateway (Kong, NGINX, or Cloudflare WAF) in front of your services to enforce strict rate limits per user/IP, blocking DDoS attacks and runaway loops before they reach your servers.
• Circuit Breakers: Implement circuit breakers so if a non-critical service slows down (e.g., analytics or recommendations), it fails gracefully without dragging down core features like messaging, feeds, or voice calls. I know for auto scale only one instance is available on northflank since I'm on free plan, I will soon go on paid plan to have many instances,but before then the system to handle this situation and yet automatically scale when instances and  other resources are available. The system should be self sustaining and scalable with fallback logic.
 
Provide/apply what needed but missing.
 I know some of these rules are already applied to some extent but make sure the system is compliant.

 problem & Task 4: this need full careful fix after consideration:  This problem needs resolve: For monetisation of contents. If the monetized user earnings are from 1. Engaged views ( no set by  admin ) not just views  2. Ad earnings from ap run ad or external served as by appodeal and monetag or any other ad service set here3. Platform set fund if applied. 
Now the app is only applying ad earnings in post shared by % 45 ,55% as set by admin as the only monetisation earnings for now , so it means, user calculating earnings using just engaged views is not the best as ad earnings could differ by location of user and ad types or ad services rate , etc . But to get things close there should be compulsory amount of ad to serve in and engaged view before it must count as engaged views or earnings. Now the issue of settlement .  Estimated earnings based on real earn and share is shown on admin revenue dashboard and the  % earn by user shown to user, user creator studio keeping all his earnings history. How do machine get real earn by app and and appodeal ad  on each post before % share . What is the updated standard industry practices and tech

Solution:  To accurately calculate real-time ad earnings per post before applying your 45%/55% split, your backend must pair Impression-Level Ad Revenue (ILR) callbacks from Appodeal with post-level attribution tags, then reconcile them against finalized network payouts at the end of the month.
Relying solely on "engaged views" to calculate payouts fails because a Tier-1 viewer (e.g., US/UK) generates significantly higher eCPM than a Tier-3 viewer (e.g., Nigeria/India), and rewarded video ads pay far more than banner ads.
Here is the standard industry architecture, technical implementation, and settlement workflow used by modern creator platforms.


1. How the Machine Gets Real Earnings Per Post (Tech Stack)

In modern ad tech (2026/2027 standards), platforms do not guess earnings using average CPMs; they ingest exact penny-level revenue for every single ad impression via Appodeal’s Impression-Level Ad Revenue (ILR) SDK & Server-to-Server (S2S) Postbacks.

Step A: Client-Side Attribution (Tagging the Post)

When a user opens a post and an ad triggers (via Appodeal or your internal ad server), your mobile app attaches metadata (Custom Parameters / Placements) to that specific ad request:
• post_id: Unique ID of the content being viewed.
• creator_id: Unique ID of the content owner.

• engaged_view_id: Session token confirming the view met your admin's minimum engagement threshold (e.g., watched >5 seconds, scrolled 50%, and served at least 1 ad).

Step B: Server-to-Server (S2S) Revenue Ingestion

Appodeal supports ILR callbacks (via SDK onImpression listener or S2S postbacks). The moment an ad finishes displaying on a user's screen, Appodeal pings your backend webhook with a JSON payload containing:
• revenue: Exact estimated dollar amount earned for that single impression (e.g., $0.0042).
• ad_type: Banner, Interstitial, Rewarded, or Native.
• country: Viewer's ISO country code.
• custom_data: Your post_id and creator_id.

(Note: For internal/direct-sold ads run by your own app, your internal ad server logs the exact CPM/CPC rate directly into the same database table).


Step C: Database Ledger & Real-Time Split

Your backend writes each impression into an append-only Ad Ledger Table and immediately applies the admin split:
• Gross Post Revenue = \(\sum \text{Impression Revenue for } \text{post\_id}\)
• Creator Share (e.g., 55%) → Credits to Creator Studio as "Estimated Earnings".
• Platform Share (e.g., 45%) → Credits to Admin Revenue Dashboard.   Serve Ad On Post
Renders ad unit in app.
Fire ILR Callback
Sends impression metadata via Appodeal.
Is View Engaged?
Discard Creator Credit
Retains 100% revenue for platform.
Not Engaged
Log Gross Impression
Records impression in ledger database.
Engaged View
Apply Admin Split
Calculates 45% platform, 55% creator.
Creator Studio Dashboard
Displays real-time estimated creator earnings.
Reconcile Monthly Payout
Deducts month-end ad network clawbacks.
Release Final Settlement
Disburses verified funds to creator.

2. Fixing the "Engaged View" vs. "Ad Served" Disconnect
To enforce your rule that an engaged view only counts when a compulsory ad is served, decouple view counting from monetizable view counting:
1. Total Views: Increments immediately on load (public vanity metric).
2. Qualified Engaged View (Monetizable): Only increments when both conditions return TRUE in the same session:
	• engagement_met == TRUE (e.g., dwell time ≥ X seconds set by Admin).
	• ad_impression_verified == TRUE (Appodeal fires onAdShown / onImpression callback for at least 1 ad).
3. Zero-Fill Protection: If Appodeal fails to fill an ad request (no ad inventory available for that user's region), the view counts as a standard view, not a monetized engaged view. This guarantees you never owe a creator money for a view that generated $0.00 in ad revenue.

3. Industry Standard Settlement Workflow (Handling Clawbacks)

Ad networks like Appodeal report Estimated ILR in real time, which can fluctuate by 2% to 8% at the end of the month due to invalid traffic (IVT) deductions, bot filtering, or currency exchange adjustments. If you pay creators immediately based on real-time estimates, your platform will lose money on clawbacks.
Follow the Two-Stage Ledger Model (used by YouTube, TikTok, and Meta).

Follow the Two-Stage Ledger Model (used by YouTube, TikTok, and Meta):

Ledger Stage	Status in Creator Studio	When It Happens	How It Works
1. Real-Time Accrual	Estimated Earnings (Pending)	Instantly per ad impression	Displays live gross revenue × creator % (e.g., 55%) using Appodeal ILR data. Clearly labeled "Estimated".
2. Monthly Reconciliation	Finalized Balance (Available)	15th–21st of the following month (after Appodeal invoices)	Admin system ingests final Appodeal payout report, calculates the variance factor (e.g., Actual Payout / Estimated ILR = 0.96), and adjusts all pending creator balances proportionally.
3. Payout Threshold	Withdrawn / Paid	On demand once threshold is met	Creator withdraws finalized funds (e.g., minimum $50 via  VIORP wallet withdrawal.

To accurately calculate real-time ad earnings per post before applying your 45%/55% split, your backend must pair Impression-Level Ad Revenue (ILR) callbacks from Appodeal with post-level attribution tags, then reconcile them against finalized network payouts at the end of the month.
Relying solely on "engaged views" to calculate payouts fails because a Tier-1 viewer (e.g., US/UK) generates significantly higher eCPM than a Tier-3 viewer (e.g., Nigeria/India), and rewarded video ads pay far more than banner ads.
Here is the standard industry architecture, technical implementation, and settlement workflow used by modern creator platforms.
1. How the Machine Gets Real Earnings Per Post (Tech Stack)
In modern ad tech (2026/2027 standards), platforms do not guess earnings using average CPMs; they ingest exact penny-level revenue for every single ad impression via Appodeal’s Impression-Level Ad Revenue (ILR) SDK & Server-to-Server (S2S) Postbacks.
Step A: Client-Side Attribution (Tagging the Post)
When a user opens a post and an ad triggers (via Appodeal or your internal ad server), your mobile app attaches metadata (Custom Parameters / Placements) to that specific ad request:
post_id: Unique ID of the content being viewed.
creator_id: Unique ID of the content owner.
engaged_view_id: Session token confirming the view met your admin's minimum engagement threshold (e.g., watched >5 seconds, scrolled 50%, and served at least 1 ad).
Step B: Server-to-Server (S2S) Revenue Ingestion
Appodeal supports ILR callbacks (via SDK onImpression listener or S2S postbacks). The moment an ad finishes displaying on a user's screen, Appodeal pings your backend webhook with a JSON payload containing:
revenue: Exact estimated dollar amount earned for that single impression (e.g., $0.0042).
ad_type: Banner, Interstitial, Rewarded, or Native.
country: Viewer's ISO country code.
custom_data: Your post_id and creator_id.
(Note: For internal/direct-sold ads run by your own app, your internal ad server logs the exact CPM/CPC rate directly into the same database table).
Step C: Database Ledger & Real-Time Split
Your backend writes each impression into an append-only Ad Ledger Table and immediately applies the admin split:
Gross Post Revenue = 

Creator Share (e.g., 55%) → Credits to Creator Studio as "Estimated Earnings".
Platform Share (e.g., 45%) → Credits to Admin Revenue Dashboard.

note: admin set and adjusts % share between user and app admin on control dashboard.

- Industry Standard Settlement Workflow (Handling Clawbacks)

4. Practical Implementation Checklist for Your Dev Team
Configure Appodeal, monetag, viorp , and any other Placements: Create distinct placements in the Appodeal dashboard (e.g., post_feed_native, post_video_interstitial) and enable Impression-Level Revenue Data in your Appodeal account settings.
Pass Custom Key-Values: Ensure your frontend passes {"post_id": "123", "creator_id": "456"} into Appodeal’s setCustomFilter or extra data payload before loading each ad.
Build an Adjustment Multiplier in Admin Panel: Add a single input field in your Admin Revenue Dashboard called Monthly Reconciliation Factor (default 1.00). When Appodeal pays your monthly invoice, divide the actual wire received by your system's total estimated revenue for that month (e.g., $9,500 received / $10,000 estimated = 0.95) and run a batch job to lock in the finalized creator earnings before opening withdrawals.

So the users earn by : 1. gifts for all users , but for monetised  users  they also earn from  app in built ad revenue % , from external Ad services like monetag and appodeal and others . And users qualified Also earn from movie box and music box system, the platform set fund for creators and it's distribution logic not available now so it's set as zero on admin dashboard.

problem 4: The admin control dashboard needs upgrade and update. the daily active today , 7 days ,30days is  showing zero that's a a tracking bug , update , correct all data count tracks 

* Localise the  pricing system for verification badge tiers and subscription, pay per pay on movie and music box .  
1. Admin Control Dashboard: Localized Pricing & Fee Matrix

Instead of hardcoding $9.99 or ₦1,500 in your frontend, build a Country Pricing Matrix in your Admin Dashboard (country_pricing_rules table) keyed by ISO country code (NG, US, GB, IN, GH, ZA, BR, etc., plus a DEFAULT USD fallback).

What Your Admin Dashboard Needs to Control per Country:

1. Currency & Gateway Routing:
	• currency_code (NGN, USD, GBP, INR, GHS) & symbol (₦, $, £)
	• primary_gateway: Auto-route  to best available gateway on viorp. E.g NG / GH to Paystack / OPay (1.5% fee) and US / UK / Global to Stripe / Google Play (pushing web checkout first to avoid the 30% store fee).
2. Subscription & Verification Badge Fees:
	• Viorp Premium Monthly/Yearly: e.g., ₦1,500/mo in Nigeria, $9.99/mo in the US, £7.99/mo in the UK.
	• tiers Verification Badge: Separate localized monthly/one-time fee per country so Nigerian creators aren't priced out while US/UK creators pay standard rates.

Creator Pool Split %: Admin slider per country (default 65% Creator Pool / 35% Viorp for Premium; 55% Creator / 45% Viorp for Ads).
Pay-Per-View (TVOD) Pricing Tiers (Movie & Music Box):
Creators shouldn't type random numbers—let them pick Tier 1 (Standard), Tier 2 (Premiere), or Tier 3 Blockbuster.  This  improvement should  the post system if need be,  and your Admin matrix automatically translates that tier into localized prices:
Tier 1 (Music Video / Short Film): ₦500 (NG) | $1.99 (US) | ₹49 (IN)
Tier 2 (Standard Movie Rental - 48h): ₦1,000 (NG) | $3.99 (US) | ₹99 (IN)
Tier 3 (Cinema Premiere / Buy): ₦1,500 (NG) | $5.99 (US) | ₹149 (IN)
Platform Commission %: Admin control for TVOD split (default 70% Producer / 30% Viorp). 

Critical : posting a large video on movie or music box crashed the server , though it reset after restart and rebuild so make my system sustainable and persistent not crashing on large upload, assign resources  I know I'm on free plan on northflank with one instance but I will soon go pro , so set my system  handle all and yet be ready to scale when more northflank resources including instances is available , a strong fallback system sustainable yet scalable system.


2. Fixing the UI Layout (Standardized Infinite Shelf System)

Right now in your screenshots, cards are overlapping vertically, showing raw database IDs (9a-cd0b-49a4-8011-3e438f2f3152) instead of titles, and mixing aspect ratios. Every section must follow one strict, clean UI component:

Standard Section Component (<MediaShelf />)

• Header Row:
	• Left: Bold Section Title (e.g., Trending Now, New & Upcoming, In Your Language, Top Music Videos).
	• Right: Clean See more › button (opens a dedicated 2-column vertical infinite-scroll grid for that exact categories 


To turn Viorp Movies & Films and Music Video into a high-converting streaming hub, you need to fix two major areas visible in your screenshots and blueprint: a unified Admin Localized Pricing Engine and a Netflix/Prime-grade Carousel & Ranking System (which will also clean up the broken card overlaps and raw UUID titles like 9a-cd0b-49a4... shown in your UI).
1. Admin Control Dashboard: Localized Pricing & Fee Matrix
Instead of hardcoding $9.99 or ₦1,500 in your frontend, build a Country Pricing Matrix in your Admin Dashboard (country_pricing_rules table) keyed by ISO country code (NG, US, GB, IN, GH, ZA, BR, etc., plus a DEFAULT USD fallback).
What Your Admin Dashboard Needs to Control per Country:
Currency & Gateway Routing:
currency_code (NGN, USD, GBP, INR, GHS) & symbol (₦, $, £)
primary_gateway: Auto-route NG / GH to Paystack / OPay (1.5% fee) and US / UK / Global to Stripe / Google Play (pushing web checkout first to avoid the 30% store fee).
Subscription & Verification Badge Fees:
Viorp Premium Monthly/Yearly: e.g., ₦1,500/mo in Nigeria, $9.99/mo in the US, £7.99/mo in the UK.
Gold/Blue Verification Badge: Separate localized monthly/one-time fee per country so Nigerian creators aren't priced out while US/UK creators pay standard rates.
Creator Pool Split %: Admin slider per country (default 65% Creator Pool / 35% Viorp for Premium; 55% Creator / 45% Viorp for Ads).
Pay-Per-View (TVOD) Pricing Tiers (Movie & Music Box):
Creators shouldn't type random numbers—let them pick Tier 1 (Standard), Tier 2 (Premiere), or Tier 3 (Blockbuster), and your Admin matrix automatically translates that tier into localized prices:
Tier 1 (Music Video / Short Film): ₦500 (NG) | $1.99 (US) | ₹49 (IN)
Tier 2 (Standard Movie Rental - 48h): ₦1,000 (NG) | $3.99 (US) | ₹99 (IN)
Tier 3 (Cinema Premiere / Buy): ₦1,500 (NG) | $5.99 (US) | ₹149 (IN)
Platform Commission %: Admin control for TVOD split (default 70% Producer / 30% Viorp).
2. Fixing the UI Layout (Standardized Infinite Shelf System)
Right now in your screenshots, cards are overlapping vertically, showing raw database IDs (9a-cd0b-49a4-8011-3e438f2f3152) instead of titles, and mixing aspect ratios. Every section must follow one strict, clean UI component:
Standard Section Component (<MediaShelf />)
Header Row:
Left: Bold Section Title (e.g., Trending Now, New & Upcoming, In Your Language, Top Music Videos).
Right: Clean See more › button (opens a dedicated 2-column vertical infinite-scroll grid for that exact category).
Horizontal Scroll Track (Right to Infinity):
Smooth horizontal snap-scroll (overflow-x: auto; scroll-snap-type: x mandatory; display: flex; gap: 12px) with cursor/offset pagination so swiping right loads more items infinitely without lagging the phone.
Uniform Card Design (Strict 2:3 Poster Ratio for Movies, 16:9 for Music Videos):
Fixed Aspect Ratio: Force aspect-ratio: 2/3 with object-fit: cover so portrait and landscape thumbnails never break the grid.
Top-Left Pill Badge: Color-coded access badge (FREE in green, PREMIUM in gold, or ₦1,000 / $3.99 localized TVOD price in purple).
Bottom Overlay: Clean 2-line title fallback (never show a raw UUID; fallback to "Untitled Film" if missing), release year, and completion/view count (142K views).

3. The Ranking & Arrangement Algorithm (Best-in-Class Logic)
To keep viewers hooked from the top of the screen down, order your sections and rank the movies inside each shelf using this exact logic:
Vertical Section Order (Top to Bottom)
Hero Spotlight Banner (Top 1 Featured Premiere): Auto-rotating top 3 trending/premiere movies with a big Watch Now / Rent CTA.
Continue Watching (Personalized): Only shown if the user has unfinished movies (progress > 5% and < 90%), ordered by last_watched_at DESC with a red progress bar at the bottom of the card.
Trending & Upcoming (Front & Center): Uses a Time-Decay Velocity Score so fresh hits beat old videos:

Why this works: A movie uploaded 6 hours ago with 70% completion jumps straight to #1, while a 3-week-old movie gradually decays so the shelf always feels alive. Also mix in "Coming Soon / Premiere" cards with a "Remind Me" bell button.
New Releases: Strictly ORDER BY published_at DESC (filtered to verified/complete metadata so test uploads don't pollute the top row).
In Your Language (Geo & Profile Matched): Automatically detects user country/language preference (e.g., Yoruba, Igbo, Hausa, Pidgin, English, Hindi) and sorts by highest completion rate within that language.
Free to Watch (AVOD Ad-Supported): High-engagement free movies sorted by average watch duration (maximizes your mid-roll ad impressions).

Blockbuster Rentals (TVOD): Paid/Premiere releases sorted by unlock conversion rate.

problems & Task 5: - Add an industry star rating system on music box and movie box.
- add gifting to movie box and music box.
- add a add /remove play listing system to movie box and movie box . Add suggestions using industry serving logic(like artist, genre category,views , trending , make sure I get the best suggestions machine). - add setting that for manual or auto next play if the  one playing finishes.
- provide all user settings for movie box don't skip anything 
- provide all user settings for music box 
- add movie and music age rating warning ⚠️ declaration. On the  post creation the age rating should be indicated.
- apply best parental control system for movie box and music box feature.
- improve my general app settings by adding parental control settings on general app settings.

Direction & suggested solutions: add your expertise i need  industry standard interface for movie box and music box . Here is a complete Product & UI/UX Specification tailored for a cross-platform Nuxt/Vue + CapacitorJS (Web, PWA, iOS, Android) application, structured into standard industry interfaces, data requirements, and full settings menus for Movie Box, Music Box, and General App Settings. you must apply and improve my suggestion where necessary only ignore when not best. 
1. Core Feature Interfaces & Logic
A. Industry Star Rating System (Movie Box & Music Box)
Interactive Rating Widget: 5-star interactive rating bar (supports half-star or whole-star increments) with tactile haptic feedback via Capacitor (@capacitor/haptics) on mobile.
Aggregate Display: Displays the average score (e.g., 4.6 ★), total rating count (e.g., (12.4K)), and a visual histogram bar breakdown (5★ down to 1★) on the media detail modal/drawer.
User State: Differentiates between "Your Rating" (highlighted in brand accent color) and "Community Average," allowing users to edit or remove their rating with a single tap.

B. Gifting System (Movie Box & Music Box)

• Trigger Point: "Gift" icon button placed prominently in the media action bar (alongside Like, Share, and Playlist) and inside the active player overlay. just apply the gifting system on viorp already 

C. Playlist Management & "Best Suggestions" Engine

• Add/Remove Playlist UI:
	• Quick Action: Single-tap + / ✓ button on media cards and player controls to save to a default "Favorites/Watchlist."
	• Multi-Playlist Drawer: Long-press or "Add to Playlist" opens a bottom sheet with checkboxes for existing playlists and a + New Playlist quick-create input at the top.
• Recommendation ("Up Next" & Feed) Logic:
	• Weighted Scoring Pipeline: Ranks candidate items using a hybrid score combining Artist/Director affinity, Genre/Category match, View/Play velocity, and Regional/Global Trending boost.
	• UI Placement: Horizontal carousels labeled "Because you watched/listened to [Title]", "Trending in [Genre]", and an expandable "Up Next" queue inside the player.
  • Auto-Play vs. Manual Next Setting:
	• Accessible both in the Player Quick-Settings Gear and Main Settings.
	• Auto-Play ON: Displays a 5-second countdown overlay at the end of a movie/episode or seamlessly crossfades to the next track in Music Box.
	• Manual Mode: Pauses at the end of playback and displays a static "Replay" or "Play Next" card.

D. Age Rating Declaration & Warning System

• Post/Upload Creation Flow:
	• Mandatory Content Classification Selector before publishing any movie or music post:
		• Movies: G, PG, PG-13, 16+, 18+ / R (plus content descriptors: Violence, Strong Language, Nudity, Substance Use).
		• Music: Clean / All Ages vs. Explicit (E) badge.
• Playback Warning Interstitial:
	• Before playing 16+, 18+, or Explicit content, display a clean, semi-transparent ⚠️ Content Advisory Overlay listing the age badge and specific descriptors (e.g., "⚠️ Rated 18+ • Contains Strong Language and Violence").
	• Includes a "Continue" button (or triggers the Parental PIN prompt if restricted).
  
2. Complete User Settings Architecture to be added to app settings 

To ensure native feel across Web, PWA, iOS, and Android, organize settings into clean grouped list sections with toggles, segmented controls, and drill-down sub-menus.

Movie Box User Settings (Complete)
Category	Setting Item	UI Control	Description / Options
Playback
Auto-Play Next	Toggle	Automatically play the next movie/episode when current finishes (Auto vs. Manual).
Auto-Play Previews	Toggle	Play silent video trailers while browsing feeds.
Default Playback Speed	Selector	0.5x, 0.75x, 1.0x (Normal), 1.25x, 1.5x, 2.0x.

Default Playback Speed	Selector	0.5x, 0.75x, 1.0x (Normal), 1.25x, 1.5x, 2.0x.
	Default Aspect Ratio	Selector	Fit to Screen, Fill / Zoom, Original.
Video Quality & Data
	Streaming Quality (Wi-Fi)	Selector	Auto, 4K Ultra HD, 1080p HD, 720p, Data Saver (480p).
	Streaming Quality (Cellular)	Selector	Auto, 1080p, 720p, Data Saver (480p).
	
Data Saver Mode	Toggle	Caps bitrate and disables background pre-fetching on mobile networks.
Audio & Subtitles
	Preferred Audio Language	Dropdown	Default spoken track language (e.g., English, French, Yoruba, etc.).
	Subtitles / Closed Captions	Toggle + Sub-menu	Enable/Disable by default + customize Font Size, Text Color, and Background Opacity.
Downloads (Offline)
	Download Video Quality	Selector	High (1080p), Standard (720p), Compact (480p).
	
Download Over Wi-Fi Only	Toggle	Prevents cellular data usage for offline downloads.
	Smart Downloads	Toggle	Automatically deletes watched episodes and downloads the next one.
	Manage Storage / Clear Cache	Action Button	Displays used MB/GB and clears cached video chunks.
Discovery & Social
	Watch History & Recommendations	Sub-menu	Pause watch history, clear history, or reset "Suggestions" algorithm.
	
Gifting Preferences	Toggle	Allow/restrict receiving gifts and show/hide gift animations on screen.
	Public Ratings & Watchlists	Toggle	Show your star ratings and public playlists on your profile.



Music Box User Settings (Complete)


Category	Setting Item	UI Control	Description / Options
Playback
	Auto-Play Similar Music	Toggle	Automatically queue suggested tracks when your playlist/album ends (Auto vs. Manual).
	Crossfade	Slider	Smooth transition between tracks (Off to 12 seconds).
	Gapless Playback	Toggle	Eliminates silence between consecutive album tracks.
	Normalize Volume	Toggle	Sets consistent volume level across all tracks.
	Background Play (PWA/Mobile)	Toggle	Keeps audio playing when screen is locked or app is minimized (MediaSession API).
Audio Quality
	Streaming Quality (Wi-Fi)	Selector	Lossless / Hi-Fi, High (320kbps), Normal (160kbps), Data Saver (96kbps).
	Streaming Quality (Cellular)	Selector	High, Normal, Data Saver.
	
Equalizer (EQ)	Sub-menu	Presets (Flat, Bass Boost, Afrobeats, Pop, Rock, Vocal) + 5-band manual sliders.
Content & Lyrics
	Allow Explicit Content	Toggle	Master switch to play or skip tracks tagged Explicit (E).
	Show Time-Synced Lyrics	Toggle	Automatically open lyrics view on supported tracks.

Downloads & Cache
	Download Audio Quality	Selector	Lossless, High (320kbps), Normal (160kbps).
	Download Over Wi-Fi Only	Toggle	Restrict offline track downloads to Wi-Fi.
	Audio Cache Limit	Selector + Action	Cap local cache (500MB, 1GB, 5GB) + Clear Audio Cache button.

Discovery & Social
	Listening History & Taste Profile	Sub-menu	Exclude specific playlists from your recommendation algorithm or reset taste profile.
	Live Listening Activity	Toggle	Share what you are currently listening to with followers.
	Gifting & Artist Tips	Toggle	Enable/disable live gift overlays during audio playback.


3. Parental Control System (App-Wide & Media-Specific)

A. General App Settings — Parental Control Section

Add a dedicated "Parental Controls & Family Safety" section inside General App Settings:
1. Master Parental Control Toggle: Protected by a 4-Digit PIN (with recovery email/OTP backup).
2. Maximum Allowed Maturity Rating:
	• Movies Cap: G Only | Up to PG | Up to PG-13 | Up to 16+ | All Content (18+).
	• Music Cap: Clean / Non-Explicit Only | Allow Explicit (E).
3. Restricted Content Behavior:
	• Option A (Hide): Completely filter out restricted movies/music from search, trending feeds, and suggestions.
	• Option B (PIN Lock): Show restricted items with a 🔒 lock badge; require the 4-digit PIN to view/play.
4. Gifting & In-App Purchase Lock: Require the Parental PIN before sending or purchasing virtual gifts.
5. Creation & Posting Restriction: Disable uploading new Movie Box or Music Box posts on child profiles.
6. Screen Time / Daily Limit: Set daily viewing/listening limits (e.g., 30m, 1h, 2h, Off) and bedtime downtime schedules.


4. Nuxt / Vue + CapacitorJS Implementation Notes

• Responsive Shell (Nuxt/Vue): Use a Bottom Navigation Bar + Swipeable Bottom Sheets on mobile viewports (< 768px) and a Left Sidebar + Centered Modals on desktop Web/PWA (>= 768px).
• Native Background Audio & PiP (CapacitorJS):
	• Integrate @capacitor-community/media or standard HTML5 Media Session API so lock-screen controls (Play, Pause, Next, Previous) work seamlessly on iOS, Android, and PWA.
	• Use Capacitor's Safe Area CSS variables (env(safe-area-inset-top) / env(safe-area-inset-bottom)) so player controls and bottom sheets never collide with iOS notches or Android gesture bars.

  generate:
• Vue 3 / Nuxt UI component code (Tailwind CSS templates for the settings screens, rating modal, or gifting)
• Database schema & API payload structure for the recommendation engine, ratings, and parental PIN locks
• CapacitorJS plugin recommendations for payments, haptics, and background media playback. perfect every other thing missing 
