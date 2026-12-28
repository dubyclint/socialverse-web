FROM node:22 AS builder

LABEL "language"="nodejs"
LABEL "framework"="nuxt.js"

WORKDIR /src

COPY package.json package-lock.json* ./

# npm ci installs the locked tree; npm install would float dependencies such as
# nuxt to versions the build has never been verified against.
RUN npm ci

COPY . .

ENV NITRO_PRESET=node-server
ENV NODE_ENV=production

RUN NODE_OPTIONS="--max-old-space-size=4096" npm run build

FROM node:22-slim AS runner

WORKDIR /app

# ffmpeg mixes the post audio track into photos/videos (server/api/media/mix.post.ts)
# fpcalc (Chromaprint) fingerprints Movies & Music uploads for copyright matching (server/utils/cinema-process.ts)
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg libchromaprint-tools && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production
ENV PORT=8080
ENV HOST=0.0.0.0

# Copy the entire .output directory (contains both server bundle and public assets)
COPY --from=builder /src/.output ./.output
# Entrypoint maps SUPABASE_* env aliases onto the NUXT_PUBLIC_* names Nitro reads
COPY --from=builder /src/scripts/start-server.mjs ./scripts/start-server.mjs

EXPOSE 8080

ENTRYPOINT ["node"]
CMD ["scripts/start-server.mjs"]
