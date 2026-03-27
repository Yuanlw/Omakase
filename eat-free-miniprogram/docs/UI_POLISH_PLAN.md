# Global UI/UX Polish Plan

## Overview
While the V2 (Multiplayer) features successfully implement a "Premium iOS" aesthetic with glassmorphism and fluid animations, legacy V1 pages (`index`, `list`) exhibit minor stylistic inconsistencies. This plan outlines steps to unify the design language globally.

## 1. Interaction Consistency (Global)
**Issue**: Active states are inconsistent. Some elements change background color, while others scale down.
**Goal**: Standardize the "Physical Buttons" feel.
- [ ] **Action**: Define a global `.clickable` or `.active-scale` class in `app.wxss`.
  ```css
  /* Recommended Global Style */
  .active-scale:active {
      transform: scale(0.96);
      transition: transform 0.1s;
  }
  ```
- [ ] **Action**: Apply to all list items, cards, and primary buttons.

## 2. List Management Page (`pages/list`)
**Issue**: The current list page uses a flat white design that feels "v1" compared to the glass/floating cards of the Lobby.
**Goal**: Upgrade to "Glassy Grouped Lists".
- [ ] **Structure**: Wrap list groups in the same simplified `glass-list-wrapper` container used in `multi-lobby`.
- [ ] **Styling**: 
  - Remove solid borders, use soft shadows.
  - Add the subtle background blur decoration orb found in the Lobby.
- [ ] **Empty State**: Replace the text-only empty state with a visual illustration (SVG/Image) consistent with V2.

## 3. Home Page (`pages/index`)
**Issue**: The distinct "Slot Machine" vibe is great, but surrounding elements feel plain.
**Goal**: Enhance atmosphere without clutter.
- [ ] **Main Button**: The "Start" mechanism is currently a tap on the machine. Consider adding a distinct "Action Button" styling if the machine interaction isn't obvious, or enhance the machine's "Pressable" affordance (shadow depth change).
- [ ] **Footer Buttons**: The "Split Actions" (Edit/Shake/Settings) functional, but visually disconnected.
  - **Proposed**: Unify them into a "Floating Bar" or "Control Pill" at the bottom, using glassmorphism (`backdrop-filter: blur(20px)`).

## 4. Typography & Color
**Issue**: Inconsistent gray scales.
**Goal**: Strict adherence to iOS System Colors.
- [ ] **Refactor**: Replace hardcoded hex values (e.g., `#ECECEC`, `#AAAAAA`) in V1 pages with `app.wxss` variables (`--ios-gray`, `--bg-gray`, etc.).

## 5. Feedback System
**Issue**: Haptic feedback (vibration) is present in the slot machine but missing in list interactions.
**Goal**: Tactile consistency.
- [ ] **Action**: Add `wx.vibrateShort({ type: 'light' })` to:
  - Tab switching (if custom).
  - List item selection.
  - Modal opening/closing.

## Recommendation
Prioritize **Item 2 (List Page)** and **Item 1 (Interaction)** as they offer the highest perceived quality improvement for the least effort.
