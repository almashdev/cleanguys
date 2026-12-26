import SwiftUI

// An Xcode UI test needs an app of its own to start from; the test works in the CleanGuys app.
@main
struct Host: App {
  var body: some Scene { WindowGroup { Text("Hand") } }
}
