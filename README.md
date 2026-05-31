# Terminal Key Mode

A VS Code extension that lets you toggle between normal VS Code keybinding behavior and shell passthrough mode in the integrated terminal.

## Features

- **Status bar indicator** showing current mode (clickable to toggle)
- **Keyboard shortcut** for quick toggling
- **Automatic restoration** of original settings when switching back to Normal mode
- **Configurable** override list for commands that should always be handled by VS Code

## Usage

### Toggle Modes

- **Status bar**: Click the "Normal" or "Shell" indicator in the status bar
- **Keyboard shortcut**: `Ctrl+Shift+Alt+T` (Windows/Linux) or `Cmd+Shift+Alt+T` (Mac)
- **Command palette**: 
  - `Terminal Key Mode: Toggle`
  - `Terminal Key Mode: Set Normal Mode`
  - `Terminal Key Mode: Set Shell Passthrough Mode`

### Modes

**Normal Mode** (default)
- VS Code handles its registered keyboard shortcuts
- Terminal receives only keys not bound to VS Code commands
- Status bar shows: `⌨ Normal`

**Shell Passthrough Mode**
- Almost all keyboard input goes directly to the shell
- VS Code shortcuts are disabled (except those in the override list)
- Status bar shows: `⚠ Shell` (with warning background)

## Configuration

### `terminalKeyMode.overrideCommands`

Array of command IDs that should always be handled by VS Code, even in Shell Passthrough mode. The extension's own toggle commands are always included automatically.

**Default:** `[]`

**Example:**
```json
{
  "terminalKeyMode.overrideCommands": [
    "workbench.action.showCommands",
    "workbench.action.quickOpen"
  ]
}
```

### `terminalKeyMode.normalModeCommands`

Array of command IDs that should work in the terminal when in Normal mode. These are added to `terminal.integrated.commandsToSkipShell` in addition to your existing configuration.

This is useful for commands that aren't in VS Code's default `commandsToSkipShell` list but you want to use while the terminal is focused (e.g., `workbench.action.toggleSidebarVisibility` for Ctrl+B).

**Default:** `[]`

**Example:**
```json
{
  "terminalKeyMode.normalModeCommands": [
    "workbench.action.toggleSidebarVisibility",
    "workbench.action.togglePanel",
    "workbench.action.toggleActivityBarVisibility"
  ]
}
```

### `terminalKeyMode.statusBarAlignment`

Position of the status bar indicator.

**Default:** `"right"`  
**Options:** `"left"`, `"right"`

### `terminalKeyMode.statusBarPriority`

Priority of the status bar indicator (higher numbers appear first).

**Default:** `100`

## Requirements

- A workspace folder must be open for the extension to work properly
- The extension writes to workspace-level settings, which override devcontainer settings

## How It Works

When the extension activates, it captures your current `terminal.integrated.commandsToSkipShell` and `terminal.integrated.allowChords` settings before making any changes.

When you switch to **Shell Passthrough mode**, the extension:

1. Negates VS Code's default `commandsToSkipShell` list (prefixing each command with `-`) except those in your override list
2. Adds your override commands (plus the extension's own toggle commands) to the list
3. Sets `allowChords` to `false` to prevent chord interception

When you switch back to **Normal mode**, it:

1. Restores your original `commandsToSkipShell` setting
2. Adds the extension's toggle commands and any `normalModeCommands` you've configured
3. Restores your original `allowChords` setting

This approach ensures that Shell Passthrough mode disables all of VS Code's default terminal keybindings while preserving your custom configuration.

## License

MIT
