export function toastError(toast: ReturnType<typeof useToast>, title: string, error: { message?: string }, fallback: string): void {
  toast.add({ color: 'error', title, description: error.message ?? fallback })
}
