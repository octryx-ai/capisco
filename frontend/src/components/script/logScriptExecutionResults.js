/** Logs a test run to the browser console, highlighting where the script was executed. */
export const logExecutionResults = (results) => {
  console.log("Script execution results:", results);

  const executionLocation = results.output && results.output._executedOn ?
    results.output._executedOn : 'unknown';

  if (executionLocation === 'backend-server') {
    console.log("%c✓ Script successfully executed on SERVER!",
      "background: green; color: white; padding: 5px; font-size: 16px; font-weight: bold;");
  } else {
    console.warn("%c⚠️ Script execution issue: Location = " + executionLocation,
      "background: orange; color: black; padding: 5px; font-size: 16px; font-weight: bold;");
  }

  if (results.output && results.output._scriptId) {
    console.log(
      "%cScript ID: " + results.output._scriptId + ", Version: " + results.output._scriptVersion,
      "background: blue; color: white; padding: 5px;"
    );
  }
};
