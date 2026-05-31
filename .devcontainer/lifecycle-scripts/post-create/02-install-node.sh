#!/bin/bash

# Installs the latest version of Node.js (includes npm and npx) system-wide.
# Dependencies: bash, curl, grep, sed, uname, tar, rm, ln, sudo

set -e

echo "=== Installing latest Node.js ==="

echo "Fetching latest Node.js version..."
NODE_VERSION=$(curl -sL "https://nodejs.org/dist/latest/SHASUMS256.txt" | grep -m1 'linux-x64.tar.xz' | sed 's/.*node-\(v[0-9.]*\)-linux.*/\1/')

if [ -z "$NODE_VERSION" ]; then
    echo "Failed to determine latest Node.js version"
    exit 1
fi

NODE_ARCH=$(uname -m)
case "$NODE_ARCH" in
    x86_64)  NODE_ARCH="x64" ;;
    aarch64) NODE_ARCH="arm64" ;;
    *)       echo "Unsupported architecture: $NODE_ARCH"; exit 1 ;;
esac

echo "Installing Node.js ${NODE_VERSION} for linux-${NODE_ARCH}..."
curl -sL "https://nodejs.org/dist/${NODE_VERSION}/node-${NODE_VERSION}-linux-${NODE_ARCH}.tar.xz" -o /tmp/node.tar.xz
sudo rm -rf /usr/local/lib/nodejs
sudo mkdir -p /usr/local/lib/nodejs
sudo tar -xJf /tmp/node.tar.xz -C /usr/local/lib/nodejs
sudo ln -sf /usr/local/lib/nodejs/node-${NODE_VERSION}-linux-${NODE_ARCH}/bin/node /usr/local/bin/node
sudo ln -sf /usr/local/lib/nodejs/node-${NODE_VERSION}-linux-${NODE_ARCH}/bin/npm /usr/local/bin/npm
sudo ln -sf /usr/local/lib/nodejs/node-${NODE_VERSION}-linux-${NODE_ARCH}/bin/npx /usr/local/bin/npx
rm -f /tmp/node.tar.xz
echo "Node version: $(node --version)"
echo "npm version: $(npm --version)"
echo "npx version: $(npx --version)"

echo "=== Node.js installation complete ==="
