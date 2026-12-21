// Faces in a folder of pictures, with the system's own face finder (macOS Vision).
// One line per picture: its name, then x,y,width,height (0 to 1, from the top left) for every face found.
import Vision
import AppKit
import Foundation

let dir = CommandLine.arguments[1]
let names = (try? FileManager.default.contentsOfDirectory(atPath: dir))?.filter { $0.hasSuffix(".jpg") }.sorted() ?? []
for name in names {
  guard let image = NSImage(contentsOfFile: dir + "/" + name), let cg = image.cgImage(forProposedRect: nil, context: nil, hints: nil) else { continue }
  let request = VNDetectFaceRectanglesRequest()
  try? VNImageRequestHandler(cgImage: cg, options: [:]).perform([request])
  var line = name
  for face in request.results ?? [] {
    let b = face.boundingBox
    line += String(format: " %.4f,%.4f,%.4f,%.4f", b.minX, 1 - b.maxY, b.width, b.height)
  }
  print(line)
}
