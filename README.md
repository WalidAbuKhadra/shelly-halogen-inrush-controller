# Shelly Halogen Inrush Controller

**Stateful inrush current suppressor for high-inductive loads.** A Shelly.js (mJS) script for the Shelly 2PM (Gen 4) designed to mitigate mains breaker trips from appliance startup spikes via a dual-output bypass circuit.

## Problem Context
High inrush current from charging capacitors or starting motors frequently trips sensitive breakers. Commercial NTC or resistor-based limiters often fail due to:
*   **Fixed Hardware Thresholds:** Engagement occurs immediately upon detecting current, failing to protect appliances with an idle power draw (5–10W) preceding the actual inrush event.
*   **Thermal Risk:** Internal resistors are typically undersized; a bypass relay failure forces the resistor to carry the full load, resulting in rapid overheating.

## Technical Design
This system utilizes a **75W Halogen bulb** as the limiting element, managed by a software state machine to ensure reliable and safe operation at high-current levels.

### Core Logic
*   **Mechanism:** Output 1 is wired in series with the limiting element and the load (configured for continuous conduction). Output 0 connects post-element to provide a low-impedance bypass.
*   **Intelligent Thresholding:** The bypass sequence initiates only when the load exceeds 6.5W. This ignores the ~5W idle draw of modern appliances, preventing premature engagement.
*   **Timed Hold-off:** A configurable 800ms delay allows the filament to suppress the inrush spike before the bypass relay closes.
*   **State Enforcement:** Continuous monitoring of relay states. Manual or cloud-based toggles into invalid configurations trigger near-instant "self-healing" corrections to maintain circuit integrity.
*   **Protection Recycling:** The bypass disengages immediately if wattage drops below 1.3W, or after a 60-second timeout if load remains below 7W, re-arming the system for the next cycle.

### Hardware & Safety
*   **Polling & Latency:** Hardware power measurement updates at ~1Hz. This sub-second latency is sufficient for the inductive startup curves of the target loads.
*   **Component Selection:** The 75W bulb offers a positive temperature coefficient. Cold resistance is calculated to maintain the load voltage within manufacturer specifications (>220V) during the idle phase. Unlike ceramic resistors, bulbs are rated for continuous duty, mitigating fire risk during bypass failure.
*   **Inductive Protection:** Circuit design incorporates an RC Snubber to protect relay contacts from inductive kickback.
*   **Assembly Theory:** Switch terminals require ferrules for stranded wire termination. Wago 221 connectors utilize internal spring-levers compatible with bare stranded wire.

## Implementation Overview
<table>
  <tr>
    <td width="35%" valign="top">
      Script designed for the Shelly mJS environment. Theoretical design intended for assembly within a waterproof junction box utilizing strain-relief glands.
      <br><br>
      <i>Note: This is purely a theoretical documentation. If you have any interest in applying this, please instead refer to a professional. Electricity is incredibly dangerous, and you are responsible for any risk you put yourself in. You assume full responsibility for any decisions you make.</i>
    </td>
    <td width="65%" valign="top">
      <img src="assets/assembly.png" width="100%" alt="Assembly Concept">
    </td>
  </tr>
</table>