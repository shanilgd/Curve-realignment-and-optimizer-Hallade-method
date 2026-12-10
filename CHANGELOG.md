# Changelog

## [1.5.2] - 2026-12-10
### Added
- **Save & Open Project (`.crp` / `.json`, `Ctrl+S` / `Ctrl+O`):** Save the complete working session (alignment grid, locks, slew limits, curve configuration, optimizer/Design Mode ranges, kinematics parameters & manual cant overrides, tamping settings, layout scale/flip, and active tab) and reopen right where you left off.
- **Full 5-Column Template & Import Support:** Generated Excel template now includes all 5 supported columns (`Stn No`, `Existing Versine (mm)`, `Proposed Versine (mm)`, `Max Slew In (mm)`, `Max Slew Out (mm)`), and Excel import dynamically parses all 5 columns.

### Fixed
- **Excel Template Headings:** Fixed bug where row 5 was left blank and header row 6 was overwritten by sample data; headings now render cleanly in row 5 above sample rows (row 6+).

### Changed
- **True Quadratic L2 Smoothness Solver (`Gentle Slew` & `Design Mode`):** Replaced the L1-proxy formulation for `l2` and `hard` modes with a true quadratic curvature-minimization solver (`SLSQP` + `trust-constr` fallback) initialized by `HiGHS` LP, distributing versine compensations gently over longer stretches when slew budget permits while strictly verifying closure, locks, slew limits, and versine gradients.

## [1.5.1] - 2026-11-23
### Fixed
- Removed artificial bumps/dips in versine diagram caused by Chart.js cubic Bézier spline interpolation; tension reduced to 0.2 for a cleaner representation of discrete station measurements.
- Corrected slew diagram retains smooth tension 0.3 for better readability.
- Arrow key navigation (Left/Right) in alignment grid now works correctly; `selectionStart` returns null for `type="number"` inputs — guards removed so all four arrow keys act as cell movers like Excel.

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
