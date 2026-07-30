# Changelog

## [1.5.0] - 2026-07-30
### Added
- Integrated a Python-based optimization engine for significantly more precise track realignment calculations.
- Added comprehensive calculation steps in the Safe Speed tooltip for all limiting restrictions (Rcd, Rca, Cd).
- Radius tooltip now correctly uses the railway standard formula R = (125 x c²) / v and explicitly details the substituted values.

### Fixed
- Fixed UI rendering where the alignment grid footer overlapped and hid behind the taskbar.
- Reordered Kinematics Excel export columns to perfectly match the UI visual order.
- Patched tooltip interpolation issues causing rendering failures on curved tracks.

### Changed
- Exact Dynamic Calculation is now fully utilized for deriving Rcd limit safe speeds.
