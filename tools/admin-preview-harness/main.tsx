import { createRoot } from "react-dom/client";
import { AdminPage } from "../../offline/AdminPage";
import "../../offline/app.css";

createRoot(document.getElementById("root")!).render(<AdminPage onBack={() => undefined} />);
