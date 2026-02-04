# Omakase UI Design Guidelines

This document establishes the UI specifications for the Omakase Mini Program. All new pages and features should adhere to these guidelines to ensure a consistent, premium iOS-style aesthetic.

## 1. Design Principles
- **Clean & Airy**: generous whitespace, light gray backgrounds, and distinct element grouping.
- **Native Polish**: mimic iOS system behaviors (scroll, bounce, blur) and visual hierarchy (Grouped Lists).
- **Subtle Depth**: use soft, diffused shadows and glassmorphism (blur) instead of heavy borders or solid colors.

## 2. Colors

### Backgrounds
- **Page Background**: `#F7F8FA` (Light Gray)
- **Card/List Background**: `#FFFFFF` (Solid White)
- **Modal Background**: `#FFFFFF` or `#FFFAF0` (Warm White for special cards)
- **Input Background**: `#F7F8FA` or `rgba(0,0,0,0.05)`

### Typography Colors
- **Primary Text**: `#1f1f1f` or `#333333` (Soft Black)
- **Secondary Text**: `#8E8E93` or `#999999` (iOS Gray)
- **Placeholder**: `#C7C7CC`

### Accents
- **Blue (Action)**: `#007AFF` (iOS System Blue)
- **Red (Destructive)**: `#FF3B30`
- **Gradients**: used sparingly for brand moments (e.g., `#667eea` -> `#764ba2` was old, prefer softer gradients now).

## 3. Typography
**Font Stack**: `-apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif`

| Style | Size | Weight | Line Height | Usage |
| :--- | :--- | :--- | :--- | :--- |
| **Large Title** | `40rpx` | 600 (Bold) | 1.2 | Page Headers (e.g., Home Title) |
| **Section Header** | `34rpx` | 600 (Bold) | 1.2 | Modal Titles, Card Headers |
| **Body (Primary)** | `30rpx` | 400 (Regular) | 1.4 | List Items, Input Text |
| **Body (Secondary)**| `28rpx` | 400 (Regular) | 1.4 | Descriptions, Subtitles |
| **Caption** | `24rpx` | 400 (Regular) | 1.4 | Footnotes, Meta Info |

## 4. Components

### Grouped Lists (The Core Pattern)
Used for settings, lists, and forms.
- **Container**:
  ```css
  width: auto;
  margin: 0 32rpx; /* Horizontal Padding */
  background: #FFFFFF;
  border-radius: 40rpx; /* Soft Radius */
  box-shadow: 0 8rpx 24rpx rgba(0, 0, 0, 0.05);
  overflow: hidden;
  ```
- **List Item (Cell)**:
  ```css
  min-height: 88rpx;
  padding: 0 32rpx;
  display: flex;
  align-items: center;
  border-bottom: 1rpx solid rgba(0,0,0,0.05); /* Internal Separator */
  ```
- **Section Title**:
  - Outside container: `padding-left: 48rpx; font-size: 24rpx; color: #8E8E93;`

### Cards
Used for distinct interactive blocks (e.g., "Create Room").
- **Style**:
  ```css
  background: #FFFFFF;
  border-radius: 32rpx;
  padding: 32rpx;
  box-shadow: 0 8rpx 24rpx rgba(0, 0, 0, 0.05);
  ```

### Buttons
- **Primary Action (Pill)**:
  ```css
  height: 96rpx;
  border-radius: 48rpx;
  background: #ECECEC; /* or Accent Color */
  color: #333; /* or White */
  font-weight: 600;
  box-shadow: 0 4rpx 12rpx rgba(0, 0, 0, 0.06);
  ```
- **Text Link**:
  - Color: `#8E8E93`
  - Font Size: `26rpx`

### Inputs
- **Form Input**:
  ```css
  height: 80rpx;
  background: rgba(0,0,0,0.05); /* Subtle gray */
  border-radius: 12rpx;
  text-align: center;
  font-size: 32rpx;
  ```

## 5. Effects

### Shadows
- **Level 1 (Subtle)**: `0 4rpx 12rpx rgba(0, 0, 0, 0.04)` (Buttons)
- **Level 2 (Float)**: `0 8rpx 24rpx rgba(0, 0, 0, 0.05)` (Cards, Lists)
- **Level 3 (Modal)**: `0 30rpx 80rpx rgba(0, 0, 0, 0.15)` (Modals)

### Blur / Glassmorphism
- **Overlay Mask**: `background: rgba(0,0,0,0.4); backdrop-filter: blur(8px);`
- **Floating Header/Footer**: `background: rgba(255,255,255,0.8); backdrop-filter: blur(10px);`

## 6. Implementation Checklist
When adding a new page:
1. [ ] Set `page { background-color: #F7F8FA; }`.
2. [ ] Use `page-container` with correct safe-area padding.
3. [ ] Use `ios-list-group` for content organization.
4. [ ] Ensure all interactive elements have `:active` states (`transform: scale(0.98)`).
5. [ ] verify text colors against the palette (no pure black `#000`).
