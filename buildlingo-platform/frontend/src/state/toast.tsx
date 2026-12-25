import { createContext, type ReactNode, useCallback, useContext, useRef, useState } from "react";

const ToastContext = createContext<(message: string) => void>(() => undefined);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const show = useCallback((text: string) => {
    clearTimeout(timer.current);
    setMessage(text);
    timer.current = setTimeout(() => setMessage(""), 4000);
  }, []);
  return (
    <ToastContext value={show}>
      {children}
      <div className="toast" role="status" data-visible={message !== ""}>
        {message}
      </div>
    </ToastContext>
  );
}

export const useToast = () => useContext(ToastContext);
