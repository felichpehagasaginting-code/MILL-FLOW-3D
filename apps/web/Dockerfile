# Production Multi-Stage Dockerfile for MILL-FLOW 3D Web Spatial Command Center
FROM node:22-alpine AS builder
WORKDIR /workspace

RUN corepack enable && corepack prepare pnpm@10 --activate

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json ./apps/web/
RUN pnpm install --frozen-lockfile

COPY apps/web ./apps/web

ARG VITE_WS_TELEMETRY_URL=ws://localhost:8080/ws/telemetry
ARG VITE_API_BASE_URL=http://localhost:8080/api
ARG VITE_VISION_API_BASE_URL=http://localhost:8090
ENV VITE_WS_TELEMETRY_URL=$VITE_WS_TELEMETRY_URL \
    VITE_API_BASE_URL=$VITE_API_BASE_URL \
    VITE_VISION_API_BASE_URL=$VITE_VISION_API_BASE_URL

RUN pnpm --filter @mill-flow/web build

FROM nginx:1.27-alpine AS runner
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /workspace/apps/web/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
