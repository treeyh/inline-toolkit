import * as vscode from 'vscode';
import { getSettings } from '../config.js';
import { formatHostMessage } from '../i18n.js';
import { resolveLocale } from '../shared/locales.js';
import { computeNextCronRuns, describeCronHuman, type CronMode } from '../shared/tools/crontab.js';
import { formatRelativeShort, toValidJwtDate } from '../shared/tools/jwt.js';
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
  kind: 'timestamp' | 'uuid' | 'jwt' | 'crontab';
  value: string;
  mode?: CronMode;
}

function escapeInlineCode(value: string, maxLen = 80, fallback = '--'): string {
  const cleaned = value.replace(/[\r\n`]+/g, ' ').trim();
  if (!cleaned) {
    return fallback;
  }
  return cleaned.length > maxLen ? `${cleaned.slice(0, maxLen)}…` : cleaned;
}

function formatClaimScalar(value: unknown): string {
  if (value === undefined) return '--';
  if (typeof value === 'object' && value !== null) {
    try {
      return JSON.stringify(value);
    } catch {
      return '--';
    }
  }
  return String(value);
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
      detectJwt: settings.hover.detectJwt,
      detectCrontab: settings.hover.detectCrontab,
      yearRange: settings.hover.timestampYearRange,
      languageId: document.languageId,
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

      const openArgs: HoverOpenPanelArgs = { kind: 'timestamp', value: match.raw };
      const isReadOnlyScheme = document.uri.scheme === 'git';
      const links = [
        buildHoverCommandLink(`$(copy) ${formatHostMessage(locale, 'hover.copyLocal')}`, HOVER_COMMAND_COPY, localFormatted),
        ...(isReadOnlyScheme
          ? []
          : [
              buildHoverCommandLink(
                `$(replace) ${formatHostMessage(locale, 'hover.replaceIso')}`,
                HOVER_COMMAND_REPLACE_ISO,
                {
                  uri: document.uri.toString(),
                  startLine: position.line,
                  startChar: match.startCol,
                  endLine: position.line,
                  endChar: match.endCol,
                  expectedRaw: match.raw,
                  replacement: buildIsoReplacementText(isoUtc, match.isQuoted),
                } satisfies HoverReplaceArgs
              ),
            ]),
        buildHoverCommandLink(`$(link-external) ${formatHostMessage(locale, 'hover.openPanel')}`, HOVER_COMMAND_OPEN_PANEL, openArgs),
      ];
      md.appendMarkdown(`\n---\n${links.join('  ·  ')}`);

      return new vscode.Hover(md, range);
    }

    if (match.kind === 'jwt') {
      const title = formatHostMessage(locale, 'hover.jwtTitle');
      const alg = typeof match.parsed.header.alg === 'string' ? match.parsed.header.alg : 'JWT';
      const sub = formatClaimScalar(match.parsed.payload.sub);
      const expDate = toValidJwtDate(match.parsed.payload.exp);
      const expStr = expDate
        ? formatDateWithPattern(expDate, localTz, settings.time.defaultFormat)
        : formatClaimScalar(match.parsed.payload.exp);
      const nowMs = Date.now();
      const expState = expDate
        ? formatHostMessage(
            locale,
            expDate.getTime() > nowMs ? 'hover.jwtValid' : 'hover.jwtExpired',
            formatRelativeShort(expDate, locale, nowMs)
          )
        : null;

      md.appendMarkdown(`**$(key) ${title}** \`${escapeInlineCode(alg, 24, 'JWT')}\`\n\n`);
      md.appendMarkdown(`- **sub**: \`${escapeInlineCode(sub, 80, '--')}\`\n`);
      md.appendMarkdown(
        `- **exp**: \`${escapeInlineCode(expStr, 64, '--')}\`${expState ? ` (${expState})` : ''}\n`
      );

      const payloadJson = JSON.stringify(match.parsed.payload, null, 2);
      const openArgs: HoverOpenPanelArgs = { kind: 'jwt', value: match.raw };
      const links = [
        buildHoverCommandLink(
          `$(copy) ${formatHostMessage(locale, 'hover.copyPayload')}`,
          HOVER_COMMAND_COPY,
          payloadJson
        ),
        buildHoverCommandLink(
          `$(link-external) ${formatHostMessage(locale, 'hover.openPanel')}`,
          HOVER_COMMAND_OPEN_PANEL,
          openArgs
        ),
      ];
      md.appendMarkdown(`\n---\n${links.join('  ·  ')}`);
      return new vscode.Hover(md, range);
    }

    if (match.kind === 'crontab') {
      const title = formatHostMessage(locale, 'hover.cronTitle');
      const human = describeCronHuman(match.parsed, locale);
      const now = new Date();
      const runs = computeNextCronRuns(match.parsed, localTz, 3, now);

      md.appendMarkdown(`**$(clock) ${title}** \`${escapeInlineCode(match.raw, 80, '--')}\`\n\n`);
      md.appendText(human);
      md.appendMarkdown('\n\n');
      if (runs.length > 0) {
        md.appendMarkdown(`**${formatHostMessage(locale, 'hover.cronNext')}**:\n`);
        for (let i = 0; i < runs.length; i++) {
          const run = runs[i]!;
          const fmt = formatDateWithPattern(run, localTz, settings.time.defaultFormat);
          const rel = formatRelativeShort(run, locale, now.getTime());
          md.appendMarkdown(`- #${i + 1}: \`${fmt}\` (${rel})\n`);
        }
      }

      const openArgs: HoverOpenPanelArgs = {
        kind: 'crontab',
        value: match.raw,
        mode: match.mode,
      };
      const links = [
        buildHoverCommandLink(
          `$(copy) ${formatHostMessage(locale, 'hover.copyHuman')}`,
          HOVER_COMMAND_COPY,
          human
        ),
        buildHoverCommandLink(
          `$(link-external) ${formatHostMessage(locale, 'hover.openPanel')}`,
          HOVER_COMMAND_OPEN_PANEL,
          openArgs
        ),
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
