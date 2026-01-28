let Modes = {
  BYPASSED: "BYPASSED",
  LIMITED: "LIMITED",
};

let MODE_OUTPUT = {};

MODE_OUTPUT[Modes.BYPASSED] = true;
MODE_OUTPUT[Modes.LIMITED] = false;

let CONFIG = {
  inrushThresholdW: 6.5,
  lowLoadThresholdW: 7.0,
  lowLoadThresholdInstantW: 1.3,

  bypassHoldoffMs: 800,
  idleTimeoutMs: 60000,
  initialStartMode: Modes.LIMITED,
};

let BypassActions = {
  ENGAGE: "ENGAGE",
  DISENGAGE: "DISENGAGE",
  SCHEDULE: "SCHEDULE",
  ABORTSCHEDULE: "ABORTSCHEDULE",
};

let STATE = {
  mode: CONFIG.initialStartMode,
  isBypassHeldOff: false,
  scheduledDisengageTimerhandle: undefined,
  lowestRecordedLoad: 9999,
};

let LOADS = {
  switch0_apower: undefined,
  switch1_apower: undefined,
};

function changeMode(newMode) {
  Shelly.call("Switch.Set", { id: 0, on: MODE_OUTPUT[newMode] });
  STATE.mode = newMode;
}

function updateStatusAndEnforceMode(event_data) {
  switch (event_data.component) {
    case "switch:0":
      if (event_data.info.event === "power_measurement") {
        LOADS.switch0_apower = event_data.info.apower;
      } else if (event_data.info.event === "toggle") {
        if (event_data.info.state && STATE.mode === Modes.LIMITED) {
          Shelly.call("Switch.Set", { id: 0, on: false });
        } else if (!event_data.info.state && STATE.mode === Modes.BYPASSED) {
          Shelly.call("Switch.Set", { id: 0, on: true });
        }
      }
      break;

    case "switch:1":
      if (event_data.info.event === "power_measurement") {
        LOADS.switch1_apower = event_data.info.apower;
      } else if (event_data.info.event === "toggle") {
        if (!event_data.info.state) {
          Shelly.call("Switch.Set", { id: 1, on: true });
        }
      }
      break;
  }
}

function cleanupScheduledDisengage() {
  let info = Timer.getInfo(STATE.scheduledDisengageTimerhandle);
  if (info) {
    console.log(
      "--LOGGER--\t",
      "Low load lasted ",
      (CONFIG.idleTimeoutMs - (info.next - Shelly.getUptimeMs())) / 1000,
      "s."
    );
  } else {
    console.log("--LOGGER--\t", "Low load timed out.");
  }

  Timer.clear(STATE.scheduledDisengageTimerhandle);
  STATE.scheduledDisengageTimerhandle = undefined;

  console.log(
    "--LOGGER--\t",
    "Lowest recorded load: ",
    STATE.lowestRecordedLoad,
    "W"
  );
  STATE.lowestRecordedLoad = 9999;
}

function switchBypass(bypassAction) {
  switch (bypassAction) {
    case BypassActions.ENGAGE:
      STATE.isBypassHeldOff = true;
      Timer.set(CONFIG.bypassHoldoffMs, false, function () {
        changeMode(Modes.BYPASSED);
        STATE.isBypassHeldOff = false;
        console.log("--LOGGER--\t", "Bypass engaged.");
      });
      console.log(
        "--LOGGER--\t",
        "Inrush of",
        LOADS.switch1_apower,
        "W.",
        "\n---LOGGER--\t",
        "Holding off bypass for",
        CONFIG.bypassHoldoffMs,
        "ms."
      );
      break;

    case BypassActions.DISENGAGE:
      changeMode(Modes.LIMITED);
      cleanupScheduledDisengage();
      console.log("--LOGGER--\t", "Bypass disengaged.");
      break;

    case BypassActions.SCHEDULE:
      if (STATE.scheduledDisengageTimerhandle) break;

      STATE.scheduledDisengageTimerhandle = Timer.set(
        CONFIG.idleTimeoutMs,
        false,
        switchBypass.bind(null, BypassActions.DISENGAGE)
      );
      console.log(
        "--LOGGER--\t",
        "Disengaging bypass in ",
        CONFIG.idleTimeoutMs / 1000,
        "s."
      );
      break;

    case BypassActions.ABORTSCHEDULE:
      if (!STATE.scheduledDisengageTimerhandle) break;

      cleanupScheduledDisengage();
      console.log(
        "--LOGGER--\t",
        "Load recovered.",
        "\n---LOGGER--\t",
        "Aborted scheduled bypass."
      );
      break;
  }
}

function evaluateLoadBypassed(event_data) {
  if (LOADS.switch0_apower >= CONFIG.lowLoadThresholdW) {
    switchBypass(BypassActions.ABORTSCHEDULE);
    return;
  }

  if (LOADS.switch0_apower < STATE.lowestRecordedLoad)
    STATE.lowestRecordedLoad = LOADS.switch0_apower;

  if (LOADS.switch0_apower <= CONFIG.lowLoadThresholdInstantW) {
    switchBypass(BypassActions.DISENGAGE);
    console.log(
      "--LOGGER--\t",
      "Super low Load.",
      "\n---LOGGER--\t",
      "Instantly disengaged bypass."
    );
    return;
  }

  switchBypass(BypassActions.SCHEDULE);
  return;
}

function evaluateLoadLimited(event_data) {
  if (LOADS.switch1_apower >= CONFIG.inrushThresholdW)
    switchBypass(BypassActions.ENGAGE);
}

function start() {
  console.log(
    "--LOGGER--\t",
    "Inrush Limiter initializing in",
    CONFIG.initialStartMode,
    "mode..."
  );
  Shelly.call("Switch.Set", {
    id: 0,
    on: MODE_OUTPUT[CONFIG.initialStartMode],
  });
  LOADS.switch0_apower = Shelly.getComponentStatus("switch:0").apower;
  Shelly.call("Switch.Set", { id: 1, on: true });
  LOADS.switch1_apower = Shelly.getComponentStatus("switch:1").apower;

  Shelly.addEventHandler(function (event_data) {
    let event_type = event_data.info["event"];

    if (event_type !== "power_measurement" && event_type !== "toggle") return;

    updateStatusAndEnforceMode(event_data);

    if (event_type !== "power_measurement") return;
    if (STATE.isBypassHeldOff) return;

    switch (STATE.mode) {
      case Modes.BYPASSED:
        if (event_data.component !== "switch:0") break;
        evaluateLoadBypassed(event_data);
        console.log("--LOGGER--\t", "Load 0:\t", LOADS.switch0_apower, "W");
        break;
      case Modes.LIMITED:
        if (event_data.component !== "switch:1") break;
        evaluateLoadLimited(event_data);
        console.log("--LOGGER--\t", "Load 1:\t", LOADS.switch1_apower, "W");
        break;
    }
  });

  console.log("--LOGGER--\t", "Inrush Limiter initialized.");
}

start();
