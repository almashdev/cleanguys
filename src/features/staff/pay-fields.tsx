/** How a payment by hand came in, the same list on a job and on Payments. */
export const PaidHow = ({ className }: { className: string }) => <label className="text-sm font-semibold">How<select name="method" className={className}><option value="etransfer">E-transfer</option><option value="cash">Cash</option><option value="cheque">Cheque</option><option value="bank">Bank transfer</option><option value="other">Other</option></select></label>;
/** Ticked only after the page refused: the money is on a bank email already, or is more than is open. */
export const Anyway = () => <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" name="anyway" className="h-5 w-5" />Record it anyway</label>;
