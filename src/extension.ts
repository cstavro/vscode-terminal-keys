import * as vscode from 'vscode';
import { DEFAULT_COMMANDS_TO_SKIP_SHELL } from './defaults';

enum Mode {
  Normal = 'normal',
  ShellPassthrough = 'shellPassthrough'
}

interface OriginalSettings {
  commandsToSkipShell?: string[];
  allowChords?: boolean;
}

const MODE_KEY = 'terminalKeyMode.mode';
const ORIGINAL_SETTINGS_KEY = 'terminalKeyMode.originalSettings';
const SP_WRITTEN_KEY = 'terminalKeyMode.shellPassthroughWritten';

const EXTENSION_COMMANDS = [
  'terminalKeyMode.toggle',
  'terminalKeyMode.setNormal',
  'terminalKeyMode.setShellPassthrough'
];

let statusBarItem: vscode.StatusBarItem;
let currentMode: Mode = Mode.Normal;
let resolvedTarget: vscode.ConfigurationTarget;
let outputChannel: vscode.OutputChannel;

function log(message: string, data?: any) {
  const timestamp = new Date().toISOString().substring(11, 23);
  if (data !== undefined) {
    outputChannel.appendLine(`[${timestamp}] ${message}: ${JSON.stringify(data, null, 2)}`);
  } else {
    outputChannel.appendLine(`[${timestamp}] ${message}`);
  }
}

export async function activate(context: vscode.ExtensionContext) {
  outputChannel = vscode.window.createOutputChannel('TerminalKeys');
  context.subscriptions.push(outputChannel);

  resolvedTarget = resolveTarget();

  const savedMode = context.globalState.get<Mode>(MODE_KEY);
  if (savedMode === Mode.Normal || savedMode === Mode.ShellPassthrough) {
    currentMode = savedMode;
  }

  const spWritten = context.globalState.get<boolean>(SP_WRITTEN_KEY, false);
  let originalSettings = context.globalState.get<OriginalSettings>(ORIGINAL_SETTINGS_KEY);

  log('activate', {
    resolvedTarget,
    savedMode,
    currentMode,
    spWritten,
    existingOriginalSettings: originalSettings,
  });

  if (!originalSettings && !spWritten) {
    const scopedCommands = readScopedValue<string[]>('commandsToSkipShell');
    const scopedAllowChords = readScopedValue<boolean>('allowChords');
    originalSettings = {
      commandsToSkipShell: scopedCommands,
      allowChords: scopedAllowChords,
    };
    await context.globalState.update(ORIGINAL_SETTINGS_KEY, originalSettings);
    log('activate: captured originalSettings', originalSettings);
  } else {
    log('activate: skipped capture', {
      reason: !originalSettings ? 'spWritten=true, workspace is polluted' : 'originalSettings already exists',
    });
  }

  createStatusBar(context);
  registerCommands(context);
  listenForConfigChanges(context);

  await applyMode(context);
}

export async function deactivate() {
  const config = vscode.workspace.getConfiguration('terminal.integrated');
  await config.update('commandsToSkipShell', undefined, resolvedTarget);
  await config.update('allowChords', undefined, resolvedTarget);
}

function resolveTarget(): vscode.ConfigurationTarget {
  if (vscode.workspace.workspaceFolders?.length) {
    return vscode.ConfigurationTarget.Workspace;
  }
  return vscode.ConfigurationTarget.Global;
}

function readScopedValue<T>(key: string): T | undefined {
  const inspected = vscode.workspace.getConfiguration('terminal.integrated').inspect<T>(key);
  log('readScopedValue', {
    key,
    resolvedTarget,
    inspected,
  });
  if (!inspected) { return undefined; }
  if (resolvedTarget === vscode.ConfigurationTarget.Workspace) {
    return inspected.workspaceValue;
  }
  return inspected.globalValue;
}

function createStatusBar(context: vscode.ExtensionContext) {
  const config = vscode.workspace.getConfiguration('terminalKeyMode');
  const alignment = config.get<'left' | 'right'>('statusBarAlignment', 'right');
  const priority = config.get<number>('statusBarPriority', 100);

  statusBarItem = vscode.window.createStatusBarItem(
    alignment === 'left' ? vscode.StatusBarAlignment.Left : vscode.StatusBarAlignment.Right,
    priority
  );
  statusBarItem.command = 'terminalKeyMode.toggle';
  statusBarItem.tooltip = 'Click to toggle terminal key mode';
  context.subscriptions.push(statusBarItem);

  updateStatusBar();
  statusBarItem.show();
}

function updateStatusBar() {
  if (currentMode === Mode.ShellPassthrough) {
    statusBarItem.text = '$(terminal) Shell';
    statusBarItem.backgroundColor = new vscode.ThemeColor('statusBarItem.warningBackground');
  } else {
    statusBarItem.text = '$(keyboard) Normal';
    statusBarItem.backgroundColor = undefined;
  }
}

function registerCommands(context: vscode.ExtensionContext) {
  context.subscriptions.push(
    vscode.commands.registerCommand('terminalKeyMode.toggle', async () => {
      currentMode = currentMode === Mode.Normal ? Mode.ShellPassthrough : Mode.Normal;
      await applyMode(context);
    }),
    vscode.commands.registerCommand('terminalKeyMode.setNormal', async () => {
      currentMode = Mode.Normal;
      await applyMode(context);
    }),
    vscode.commands.registerCommand('terminalKeyMode.setShellPassthrough', async () => {
      currentMode = Mode.ShellPassthrough;
      await applyMode(context);
    })
  );
}

function listenForConfigChanges(context: vscode.ExtensionContext) {
  context.subscriptions.push(
    vscode.workspace.onDidChangeConfiguration(async (e) => {
      log('config change detected', {
        affectsOverrideCommands: e.affectsConfiguration('terminalKeyMode.overrideCommands'),
        affectsNormalModeCommands: e.affectsConfiguration('terminalKeyMode.normalModeCommands'),
        affectsStatusBarAlignment: e.affectsConfiguration('terminalKeyMode.statusBarAlignment'),
        affectsStatusBarPriority: e.affectsConfiguration('terminalKeyMode.statusBarPriority'),
        affectsTerminalIntegrated: e.affectsConfiguration('terminal.integrated'),
      });

      if (
        e.affectsConfiguration('terminalKeyMode.overrideCommands') ||
        e.affectsConfiguration('terminalKeyMode.normalModeCommands') ||
        e.affectsConfiguration('terminalKeyMode.statusBarAlignment') ||
        e.affectsConfiguration('terminalKeyMode.statusBarPriority')
      ) {
        if (
          e.affectsConfiguration('terminalKeyMode.statusBarAlignment') ||
          e.affectsConfiguration('terminalKeyMode.statusBarPriority')
        ) {
          statusBarItem.dispose();
          createStatusBar(context);
        }
        await applyMode(context);
      }
    })
  );
}

async function applyMode(context: vscode.ExtensionContext) {
  const terminalConfig = vscode.workspace.getConfiguration('terminal.integrated');
  const originalSettings = context.globalState.get<OriginalSettings>(ORIGINAL_SETTINGS_KEY);

  const sendKeybindingsToShell = terminalConfig.get<boolean>('sendKeybindingsToShell');
  const inspectCommands = terminalConfig.inspect<string[]>('commandsToSkipShell');
  const inspectAllowChords = terminalConfig.inspect<boolean>('allowChords');
  
  log('applyMode start', {
    currentMode,
    originalSettings,
    sendKeybindingsToShell,
    commandsToSkipShell: {
      defaultValue: inspectCommands?.defaultValue,
      globalValue: inspectCommands?.globalValue,
      workspaceValue: inspectCommands?.workspaceValue,
      workspaceFolderValue: inspectCommands?.workspaceFolderValue,
    },
    allowChords: {
      defaultValue: inspectAllowChords?.defaultValue,
      globalValue: inspectAllowChords?.globalValue,
      workspaceValue: inspectAllowChords?.workspaceValue,
      workspaceFolderValue: inspectAllowChords?.workspaceFolderValue,
    },
  });

  if (sendKeybindingsToShell) {
    log('WARNING: sendKeybindingsToShell is enabled, this overrides commandsToSkipShell');
  }

  if (currentMode === Mode.ShellPassthrough) {
    const config = vscode.workspace.getConfiguration('terminalKeyMode');
    const overrideCommands = config.get<string[]>('overrideCommands', []);
    const allOverrideCommands = [...new Set([...overrideCommands, ...EXTENSION_COMMANDS])];

    const commandsToNegate = DEFAULT_COMMANDS_TO_SKIP_SHELL.filter(cmd => !allOverrideCommands.includes(cmd));
    const negatedCommands = commandsToNegate.map(cmd => `-${cmd}`);
    const commandsToSkipShell = [...negatedCommands, ...allOverrideCommands];

    log('ShellPassthrough: writing config', {
      allOverrideCommands,
      negatedCommandsCount: negatedCommands.length,
      commandsToSkipShellCount: commandsToSkipShell.length,
    });

    await terminalConfig.update('commandsToSkipShell', commandsToSkipShell, resolvedTarget);
    await terminalConfig.update('allowChords', false, resolvedTarget);
    await context.globalState.update(SP_WRITTEN_KEY, true);
  } else {
    const config = vscode.workspace.getConfiguration('terminalKeyMode');
    const normalModeCommands = config.get<string[]>('normalModeCommands', []);
    const baseCommands = originalSettings?.commandsToSkipShell ?? [];
    const commandsValue = [...new Set([...baseCommands, ...EXTENSION_COMMANDS, ...normalModeCommands])];
    const allowChordsValue = originalSettings?.allowChords ?? true;

    log('Normal: restoring config', {
      baseCommands,
      normalModeCommands,
      commandsValue,
      allowChordsValue,
    });

    await terminalConfig.update('commandsToSkipShell', commandsValue, resolvedTarget);
    await terminalConfig.update('allowChords', allowChordsValue, resolvedTarget);
    await context.globalState.update(SP_WRITTEN_KEY, false);
  }

  await context.globalState.update(MODE_KEY, currentMode);
  await vscode.commands.executeCommand('setContext', 'terminalKeyMode.isShellPassthrough', currentMode === Mode.ShellPassthrough);
  updateStatusBar();

  const inspected = terminalConfig.inspect<string[]>('commandsToSkipShell');
  log('applyMode complete', {
    workspaceValue: inspected?.workspaceValue,
    workspaceAllowChords: terminalConfig.inspect<boolean>('allowChords')?.workspaceValue,
  });
}
