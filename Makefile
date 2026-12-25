# Dev server: reachable on the LAN (e.g. from a tablet) at a fixed port.
PORT ?= 61767

.PHONY: server
server:
	npx vite --host 0.0.0.0 --port $(PORT) --strictPort
