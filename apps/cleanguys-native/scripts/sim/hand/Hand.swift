import XCTest

// A finger on the app that hands.mjs has already opened on the right page (REQ-120, REQ-135). STEPS is a JSON list of steps, each a list of words:
//   shot NAME                    a picture, and what the page says beside it (.txt)
//   wait SECONDS
//   tap LABEL, press LABEL       a button that stands still, a button further down the page
//   type FIELD WORDS NAME        words in a field: a picture with the keyboard up and one with the words; the keyboard must not cover it
//   holds FIELD WORDS NAME       the field still has exactly these words
//   enter                        the return key
//   stroke NAME X Y X2 Y2        a line in the signature box, in parts of the box; the page must stand still
//   photo NAME                   the first photo in the phone's own picker
//   picker NAME, add NAME        the two halves of it, for a phone that hands.mjs touches itself in between (the iPhone Duo)
//   where LABEL                  says where a button stands
@MainActor final class Hand: XCTestCase {
  private let app = XCUIApplication(bundleIdentifier: "ca.cleanguys.app")
  private let env = ProcessInfo.processInfo.environment

  override func setUp() { continueAfterFailure = false; app.activate() }
  private func wait(_ s: Double) { Thread.sleep(forTimeInterval: s) }
  private func shot(_ name: String) {
    let file = "\(env["OUT"] ?? "/tmp")/\(name)"
    // the iPhone Duo has two screens and the one not in use is black: the picture with the most in it is the one a person sees
    try? XCUIScreen.screens.map { $0.screenshot().pngRepresentation }.max { $0.count < $1.count }?.write(to: URL(fileURLWithPath: file + ".png"))
    try? app.debugDescription.write(toFile: file + ".txt", atomically: true, encoding: .utf8)
  }
  private func at(_ x: CGFloat, _ y: CGFloat) -> XCUICoordinate { app.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: x, dy: y)) }

  private func button(_ label: String) -> XCUIElement {
    for _ in 0..<30 {
      for how in ["label == %@", "label BEGINSWITH %@"] {
        let all = app.buttons.matching(NSPredicate(format: how, label)); if let e = all.allElementsBoundByIndex.first(where: { $0.isHittable }) ?? (all.count > 0 ? all.firstMatch : nil) { return e }
      }
      wait(1)
    }
    shot("missing"); XCTFail("\"\(label)\" is not on the page"); return app.buttons.firstMatch
  }
  /// an empty long box is named by its label and its hint together
  private func field(_ label: String) -> XCUIElement {
    let e = app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH %@ AND (elementType == %d OR elementType == %d)", label, XCUIElement.ElementType.textView.rawValue, XCUIElement.ElementType.textField.rawValue)).firstMatch
    if !e.waitForExistence(timeout: 30) { shot("missing"); XCTFail("the field \"\(label)\" is not on the page") }
    return e
  }
  /// Down the page until a finger can reach it. The finger stays at the very side: in the middle it could draw in the signature box.
  private func reach(_ e: XCUIElement) {
    let h = app.frame.height
    for _ in 0..<25 where !(e.isHittable && e.frame.midY < h * 0.85) {
      let was = e.frame.minY, up = e.frame.midY > h * 0.5
      at(app.frame.width * 0.03, h * (up ? 0.7 : 0.35)).press(forDuration: 0.05, thenDragTo: at(app.frame.width * 0.03, h * (up ? 0.35 : 0.7))); wait(0.8)
      if abs(e.frame.minY - was) < 1 { break }
    }
  }
  private func write(_ label: String, _ words: String, _ name: String) {
    let box = field(label), keys = app.keyboards.firstMatch
    if !box.isHittable || box.frame.maxY > app.frame.height - 30 { reach(box) } // not for the box of a sheet: a drag beside a sheet closes it
    box.tap(); if !keys.waitForExistence(timeout: 10) { box.tap() } // the first touch on a page that is still settling can go lost
    let up = keys.waitForExistence(timeout: 10); wait(1); shot("\(name)-keyboard")
    XCTAssertTrue(up, "\(name): no keyboard came up")
    for letter in words { app.typeText(String(letter)) }; wait(1.5); shot("\(name)-typed")
    let now = field(label), said = now.value as? String ?? ""
    print("SEEN \(name): field \(now.frame), keyboard \(keys.frame), words \(said)")
    XCTAssertEqual(said, words, "\(name): the words are not in the field")
    XCTAssertLessThanOrEqual(now.frame.maxY, keys.frame.minY + 1, "\(name): the keyboard covers the field")
  }
  private func stroke(_ name: String, _ p: [CGFloat]) {
    let under = button("Clear the signature"); reach(under); let f = under.frame, h: CGFloat = 160, y = f.minY - 8 - h // the box stands over its button
    at(f.minX + f.width * p[0], y + h * p[1]).press(forDuration: 0.05, thenDragTo: at(f.minX + f.width * p[2], y + h * p[3])); wait(1.5); shot(name)
    XCTAssertTrue(under.exists, "\(name): the page went away under the stroke")
    XCTAssertEqual(under.frame.minY, f.minY, accuracy: 3, "\(name): the page moved under the stroke")
  }
  /// The photos of the picker, and where they stand.
  private func picker(_ name: String) -> [CGRect] {
    // the phone's own picker is another program: its photos show as images named by their date
    let all = app.images.matching(NSPredicate(format: "label BEGINSWITH[c] 'Photo' OR label BEGINSWITH[c] 'Screenshot' OR identifier CONTAINS 'PXGGridLayout'"))
    let there = all.firstMatch.waitForExistence(timeout: 60); wait(3); shot("\(name)-picker"); XCTAssertTrue(there, "the photo library shows no photo")
    // the page behind the picker and the picker's side list have images named Photo too: the picker's own carry its identifier, or are at least wide
    let found = all.allElementsBoundByIndex.map { (own: $0.identifier.contains("PXGGridLayout"), at: $0.frame) }
    let own = (found.contains { $0.own } ? found.filter { $0.own } : found).map { $0.at }.filter { $0.width > 50 && $0.minY > 60 }
    print("SEEN \(name): page \(app.frame.size), \(found.prefix(12).map { "\($0.own ? "own" : "other") \($0.at)" })")
    if let one = own.first { print("SEEN AT \(one.midX) \(one.midY)") }
    return own
  }
  /// The picker's tick is live once a photo is chosen; a picker that is gone took its one photo and closed.
  private var add: XCUIElement { app.buttons.matching(NSPredicate(format: "label == 'Add' OR label == 'Done' OR label BEGINSWITH 'Add ('")).firstMatch }
  private func send(_ name: String) {
    shot("\(name)-chosen"); let tick = add; if tick.exists { XCTAssertTrue(tick.isEnabled, "\(name): no photo was chosen"); tick.tap() }
    wait(2.5); shot("\(name)-sending")
  }
  private func photo(_ name: String) {
    for one in picker(name).prefix(3) { at(one.midX, one.midY).tap(); wait(2); if !add.exists || add.isEnabled { break } }
    send(name)
  }

  func testSteps() throws {
    let steps = try XCTUnwrap(JSONSerialization.jsonObject(with: Data((env["STEPS"] ?? "[]").utf8)) as? [[String]])
    for s in steps {
      switch s[0] {
      case "shot": shot(s[1])
      case "wait": wait(Double(s[1]) ?? 1)
      case "tap": button(s[1]).tap(); wait(1.5)
      case "press": let b = button(s[1]); reach(b); b.tap(); wait(1.5)
      case "type": write(s[1], s[2], s[3])
      case "holds":
        let said = field(s[1]).value as? String ?? ""; shot(s[3]); print("SEEN \(s[3]): words \(said)")
        XCTAssertEqual(said, s[2], "\(s[3]): the words are not the ones that were written")
      case "enter": app.typeText("\n"); wait(1.5)
      case "stroke": stroke(s[1], s[2...].map { CGFloat(Double($0) ?? 0) })
      case "photo": photo(s[1])
      case "picker": _ = picker(s[1])
      case "add": send(s[1])
      case "where": let f = button(s[1]).frame; print("SEEN AT \(f.minX) \(f.minY) \(f.width)")
      default: XCTFail("no such step: \(s[0])")
      }
    }
  }
}
