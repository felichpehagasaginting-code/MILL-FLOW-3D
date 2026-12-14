# Production Multi-Stage Dockerfile for MILL-FLOW 3D Go Telemetry Backbone
FROM golang:1.24-alpine AS builder
WORKDIR /src

COPY go.mod go.sum ./
RUN go mod download

COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/millflow-telemetry ./cmd/server

FROM gcr.io/distroless/static-debian12:nonroot AS runner
COPY --from=builder /out/millflow-telemetry /usr/local/bin/millflow-telemetry
ENV PORT=8080
EXPOSE 8080
USER nonroot:nonroot
ENTRYPOINT ["/usr/local/bin/millflow-telemetry"]
