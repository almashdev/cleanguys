/** On every form that changes what a client agreed to. Off: no email goes out, the item says it was not emailed and staff can send it later. */
export function TellClient() {
  return <label className="flex min-h-11 w-full items-center gap-2 text-sm font-semibold"><input type="checkbox" name="tell" defaultChecked className="h-5 w-5 accent-teal-700" />Tell the client by email</label>;
}
