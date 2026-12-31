import { StatusBar } from "expo-status-bar";
import { LiveApp } from "./src/live/LiveApp";
import { demoEnabled, AppProvider } from "./src/app/AppProvider";
import { RootNavigator } from "./src/navigation/RootNavigator";
export default function App() {
  if (!demoEnabled) return <LiveApp />;
  return <AppProvider><StatusBar style="auto" /><RootNavigator /></AppProvider>;
}
