/**
 * React continuation of the raw terminal boot splash. The raw splash hands the
 * terminal over at the first Ink frame, while the DSH host may still be
 * composing its base plugins (~3s). This screen keeps the same whale, wordmark
 * and shimmer animation on screen until the startup session is ready, so the
 * launchpad never flashes a "starting DSH…" placeholder in between.
 */
import React from 'react'
import { Box, Text, useAnimationFrame, useTerminalSize } from '../ui.js'
import type { Color } from '../ink/styles.js'
import {
  SPLASH_SUBTITLE_TEXT,
  SPLASH_SUBTITLE_WIDTH,
  SPLASH_TINY_TITLE,
  SPLASH_TINY_WIDTH,
  SPLASH_WORDMARK_GRID,
  SPLASH_WORDMARK_WIDTH,
  splashIndicatorColor,
  splashTinyTitleColor,
  splashWhaleRuns,
  splashWordmarkColor,
  startupSplashColorEnabled,
  startupSplashElapsedMs,
  type SplashWhaleRun,
} from '../startupSplash.js'

const rgbString = (rgb: readonly [number, number, number]): Color => `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`
const SUBTITLE_COLOR: Color = 'rgb(150,180,230)'
const SINGLE_INDICATOR_COLOR: Color = 'rgb(150,200,255)'

function WhalePose({ elapsedMs, color }: { readonly elapsedMs: number; readonly color: boolean }): React.ReactNode {
  const rows = splashWhaleRuns(elapsedMs, color)
  return (
    <Box flexDirection="column" alignItems="center">
      {rows.map((runs, rowIndex) => (
        <Text key={rowIndex} wrap="truncate-end">
          {color
            ? runs.map((run: SplashWhaleRun, index) => (
              <Text
                key={index}
                color={run.fg === undefined ? undefined : rgbString(run.fg)}
                backgroundColor={run.bg === undefined ? undefined : rgbString(run.bg)}
              >
                {run.text}
              </Text>
            ))
            : runs.map(run => run.text).join('')}
        </Text>
      ))}
    </Box>
  )
}

function Wordmark({ elapsedMs, color }: { readonly elapsedMs: number; readonly color: boolean }): React.ReactNode {
  return (
    <Box flexDirection="column" alignItems="center">
      {SPLASH_WORDMARK_GRID.map((row, rowIndex) => (
        <Text key={rowIndex} wrap="truncate-end">
          {color
            ? Array.from(row, (char, x) => (
              <Text key={x} color={char === ' ' ? undefined : rgbString(splashWordmarkColor(x, elapsedMs))}>{char}</Text>
            ))
            : row}
        </Text>
      ))}
    </Box>
  )
}

function TinyTitle({ elapsedMs, color }: { readonly elapsedMs: number; readonly color: boolean }): React.ReactNode {
  return (
    <Text>
      {color
        ? Array.from(SPLASH_TINY_TITLE, (char, x) => (
          <Text key={x} color={rgbString(splashTinyTitleColor(x, elapsedMs))}>{char}</Text>
        ))
        : SPLASH_TINY_TITLE}
    </Text>
  )
}

function Indicator({
  elapsedMs,
  color,
  dots,
}: {
  readonly elapsedMs: number
  readonly color: boolean
  readonly dots: number
}): React.ReactNode {
  const count = Math.max(1, dots)
  if (count === 1) {
    const char = Math.floor(elapsedMs / 140) % 2 === 0 ? '●' : '·'
    return <Text color={color ? SINGLE_INDICATOR_COLOR : undefined}>{char}</Text>
  }
  const active = Math.floor(elapsedMs / 140) % count
  return (
    <Text>
      {Array.from({ length: count }, (_, index) => {
        const char = index === active ? '●' : '·'
        return (
          <Text key={index} color={color ? rgbString(splashIndicatorColor(index === active)) : undefined}>
            {index > 0 ? ` ${char}` : char}
          </Text>
        )
      })}
    </Text>
  )
}

export function StartupBootScreen(): React.ReactNode {
  const { columns, rows } = useTerminalSize()
  const [ref] = useAnimationFrame(33)
  const elapsedMs = startupSplashElapsedMs()
  const color = startupSplashColorEnabled(process.env)
  const subtitle = <Text color={color ? SUBTITLE_COLOR : undefined}>{SPLASH_SUBTITLE_TEXT}</Text>

  let content: React.ReactNode
  if (columns >= 42 && rows >= 23) {
    content = (
      <>
        <WhalePose elapsedMs={elapsedMs} color={color} />
        <Box height={1} />
        <Wordmark elapsedMs={elapsedMs} color={color} />
        <Box height={1} />
        {subtitle}
        <Box height={1} />
        <Indicator elapsedMs={elapsedMs} color={color} dots={columns >= 14 ? 5 : 1} />
      </>
    )
  } else if (columns >= SPLASH_WORDMARK_WIDTH && rows >= 7) {
    const includeSubtitle = rows >= 9 && columns >= SPLASH_SUBTITLE_WIDTH
    content = (
      <>
        <Wordmark elapsedMs={elapsedMs} color={color} />
        <Box height={1} />
        {includeSubtitle && subtitle}
        {includeSubtitle && <Box height={1} />}
        <Indicator elapsedMs={elapsedMs} color={color} dots={columns >= 13 ? 5 : 1} />
      </>
    )
  } else if (columns >= SPLASH_TINY_WIDTH && rows >= 3) {
    content = (
      <>
        <TinyTitle elapsedMs={elapsedMs} color={color} />
        <Box height={1} />
        <Indicator elapsedMs={elapsedMs} color={color} dots={1} />
      </>
    )
  } else if (columns >= SPLASH_TINY_WIDTH && rows >= 2) {
    content = (
      <>
        <TinyTitle elapsedMs={elapsedMs} color={color} />
        <Indicator elapsedMs={elapsedMs} color={color} dots={1} />
      </>
    )
  } else {
    content = <Indicator elapsedMs={elapsedMs} color={color} dots={1} />
  }

  return (
    <Box
      ref={ref}
      width="100%"
      height={rows}
      flexDirection="column"
      justifyContent="center"
      alignItems="center"
    >
      {content}
    </Box>
  )
}
