import { useEffect, useState } from "react";

/**
 * Debounces a rapidly changing value (typically a search input) so paginated
 * queries fire once the user pauses instead of on every keystroke.
 */
export function useDebouncedValue<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);

  return debounced;
}
