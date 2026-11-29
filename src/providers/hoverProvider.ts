import * as vscode from 'vscode';
import { getSettings } from '../config.js';
import { formatHostMessage } from '../i18n.js';
import { resolveLocale } from '../shared/locales.js';
import {
  formatDateWithPattern,
  formatInZone,
  formatUtcOffset,
  getSystemTimezone,
  getTimezoneDisplayName,
  getTimezoneOffsetMinutes,
} from '../shared/tools/timezone.js';
import {
  buildHoverCommandLink,
  buildIsoReplacementText,
  findHoverMatchInLine,
} from './hoverLogic.js';

export const HOVER_COMMAND_COPY = 'inlineToolkit.hoverCopy';
export const HOVER_COMMAND_REPLACE_ISO = 'inlineToolkit.hoverReplaceIso';
export const HOVER_COMMAND_OPEN_PANEL = 'inlineToolkit.hoverOpenPanel';

export interface HoverReplaceArgs {
  uri: string;
  startLine: number;
  startChar: number;
  endLine: number;
  endChar: number;
  expectedRaw: string;
  replacement: string;
}

export interface HoverOpenPanelArgs {
  kind: 'timestamp' | 'uuid';
  value: string;
}

export class InlineToolkitHoverProvider implements vscode.HoverProvider {
  public provideHover(
    document: vscode.TextDocument,
    position: vscode.Position
  ): vscode.ProviderResult<vscode.Hover> {
    const settings = getSettings();
    if (!settings.hover.enabled) {
      return null;
    }
    if (settings.hover.excludeLanguages.includes(document.languageId)) {
      return null;
    }

    const line = document.lineAt(position.line);
    const match = findHoverMatchInLine(line.text, position.character, {
      detectTimestamp: settings.hover.detectTimestamp,
      detectUuidV7: settings.hover.detectUuidV7,
      yearRange: settings.hover.timestampYearRange,
    });

    if (!match) {
      return null;
    }

    const locale = resolveLocale(settings.ui.language, vscode.env.language);
    const range = new vscode.Range(
      new vscode.Position(position.line, match.startCol),
      new vscode.Position(position.line, match.endCol)
    );

    const md = new vscode.MarkdownString();
    md.supportThemeIcons = true;
    md.isTrusted = {
      enabledCommands: [HOVER_COMMAND_COPY, HOVER_COMMAND_REPLACE_ISO, HOVER_COMMAND_OPEN_PANEL],
    };

    const localTz = getSystemTimezone();

    if (match.kind === 'timestamp') {
      const unitBadge = formatHostMessage(locale, `hover.unit.${match.unit}`);
      const title = formatHostMessage(locale, 'hover.tsTitle');
      const localOff = formatUtcOffset(getTimezoneOffsetMinutes(match.date, localTz));
      const localLabel = formatHostMessage(locale, 'hover.localTime', localOff);
      const localFormatted = formatDateWithPattern(match.date, localTz, settings.time.defaultFormat);
      const isoUtc = match.date.toISOString();

      md.appendMarkdown(`**$(zap) ${title}** \`${unitBadge}\`\n\n`);
      md.appendMarkdown(`- **${localLabel}**: \`${localFormatted}\`\n`);
      md.appendMarkdown(`- **UTC (ISO)**: \`${isoUtc}\`\n`);

      for (const tzId of settings.time.favoriteTimezones) {
        if (tzId === 'UTC' || tzId === 'Etc/UTC') {
          continue;
        }
        const off = formatUtcOffset(getTimezoneOffsetMinutes(match.date, tzId));
        const name = getTimezoneDisplayName(tzId, locale);
        const formatted = formatDateWithPattern(match.date, tzId, settings.time.defaultFormat);
        md.appendMarkdown(`- **★ ${name} (${off})**: \`${formatted}\`\n`);
      }

      const replaceArgs: HoverReplaceArgs = {
        uri: document.uri.toString(),
        startLine: position.line,
        startChar: match.startCol,
        endLine: position.line,
        endChar: match.endCol,
        expectedRaw: match.raw,
        replacement: buildIsoReplacementText(isoUtc, match.isQuoted),
      };
      const openArgs: HoverOpenPanelArgs = { kind: 'timestamp', value: match.raw };

      const links = [
        buildHoverCommandLink(`$(copy) ${formatHostMessage(locale, 'hover.copyLocal')}`, HOVER_COMMAND_COPY, localFormatted),
        buildHoverCommandLink(`$(replace) ${formatHostMessage(locale, 'hover.replaceIso')}`, HOVER_COMMAND_REPLACE_ISO, replaceArgs),
        buildHoverCommandLink(`$(link-external) ${formatHostMessage(locale, 'hover.openPanel')}`, HOVER_COMMAND_OPEN_PANEL, openArgs),
      ];
      md.appendMarkdown(`\n---\n${links.join('  ·  ')}`);

      return new vscode.Hover(md, range);
    }

    // UUID v7
    const title = formatHostMessage(locale, 'hover.uuidTitle');
    const badge = formatHostMessage(locale, 'hover.uuidBadge');
    const createdLabel = formatHostMessage(locale, 'hover.embeddedTime');
    const msTsLabel = formatHostMessage(locale, 'hover.msTs');
    const localStr = formatInZone(match.v7Date, localTz, true);
    const isoUtc = match.v7Date.toISOString();
    const openArgs: HoverOpenPanelArgs = { kind: 'uuid', value: match.raw };

    md.appendMarkdown(`**$(zap) ${title}** \`${badge}\`\n\n`);
    md.appendMarkdown(`- **${createdLabel}**: \`${localStr}\`\n`);
    md.appendMarkdown(`- **UTC (ISO)**: \`${isoUtc}\`\n`);
    md.appendMarkdown(`- **${msTsLabel}**: \`${match.v7TimestampMs}\`\n`);
    md.appendMarkdown(
      `\n---\n${buildHoverCommandLink(`$(link-external) ${formatHostMessage(locale, 'hover.parsePanel')}`, HOVER_COMMAND_OPEN_PANEL, openArgs)}`
    );

    return new vscode.Hover(md, range);
  }
}
