// manual.js -- written by tools/manual.py from design/manual/ (do not edit): the apps' manual,
// its tours and the journey diagram (docs/RELEASE_PLAN.md P7).
// Owner: Agastya. Copyright (c) 2026 Agastya. All rights reserved.
export const MANUAL = {
 "images": {
  "journey": "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAxMDAwIDI1MCIgd2lkdGg9IjEwMDAiIGhlaWdodD0iMjUwIiBmb250LWZhbWlseT0iSW50ZXIsIEFyaWFsLCBzYW5zLXNlcmlmIiByb2xlPSJpbWciIGFyaWEtbGFiZWw9IlRoZSBqb3VybmV5IG9mIGEgbm9kZSI+CjxyZWN0IHdpZHRoPSIxMDAlIiBoZWlnaHQ9IjEwMCUiIGZpbGw9IiNmZmZmZmYiLz4KPGRlZnM+PG1hcmtlciBpZD0iYSIgdmlld0JveD0iMCAwIDEwIDEwIiByZWZYPSI5IiByZWZZPSI1IiBtYXJrZXJXaWR0aD0iNyIgbWFya2VySGVpZ2h0PSI3IiBvcmllbnQ9ImF1dG8iPjxwYXRoIGQ9Ik0wLDAgTDEwLDUgTDAsMTAgeiIgZmlsbD0iIzQ3NTU2OSIvPjwvbWFya2VyPjwvZGVmcz4KPHRleHQgeD0iNTAwLjAiIHk9IjI2IiB0ZXh0LWFuY2hvcj0ibWlkZGxlIiBmb250LXNpemU9IjE3IiBmb250LXdlaWdodD0iNjAwIiBmaWxsPSIjMGYxNzJhIj5Gcm9tIGFuIGF1dGhvciB0byBhIHJlbGVhc2U8L3RleHQ+CjxyZWN0IHg9IjIxIiB5PSI0NiIgd2lkdGg9IjExOCIgaGVpZ2h0PSI5MiIgcng9IjEwIiBmaWxsPSIjZTBmMmZlIiBzdHJva2U9IiMzMzQxNTUiIHN0cm9rZS13aWR0aD0iMS4yIi8+Cjx0ZXh0IHg9IjgwIiB5PSI3NiIgdGV4dC1hbmNob3I9Im1pZGRsZSIgZm9udC1zaXplPSIxNSIgZm9udC13ZWlnaHQ9IjYwMCIgZmlsbD0iIzBmMTcyYSI+MSBXcml0ZTwvdGV4dD4KPHRleHQgeD0iODAiIHk9IjEwMCIgdGV4dC1hbmNob3I9Im1pZGRsZSIgZm9udC1zaXplPSIxMiIgZmlsbD0iIzMzNDE1NSI+YXV0aG9yPC90ZXh0Pgo8dGV4dCB4PSI4MCIgeT0iMTIwIiB0ZXh0LWFuY2hvcj0ibWlkZGxlIiBmb250LXNpemU9IjEyIiBmaWxsPSIjNjQ3NDhiIj5ub2RlIGFwcDwvdGV4dD4KPHJlY3QgeD0iMTYxIiB5PSI0NiIgd2lkdGg9IjExOCIgaGVpZ2h0PSI5MiIgcng9IjEwIiBmaWxsPSIjZTBmMmZlIiBzdHJva2U9IiMzMzQxNTUiIHN0cm9rZS13aWR0aD0iMS4yIi8+Cjx0ZXh0IHg9IjIyMCIgeT0iNzYiIHRleHQtYW5jaG9yPSJtaWRkbGUiIGZvbnQtc2l6ZT0iMTUiIGZvbnQtd2VpZ2h0PSI2MDAiIGZpbGw9IiMwZjE3MmEiPjIgQ2hlY2s8L3RleHQ+Cjx0ZXh0IHg9IjIyMCIgeT0iMTAwIiB0ZXh0LWFuY2hvcj0ibWlkZGxlIiBmb250LXNpemU9IjEyIiBmaWxsPSIjMzM0MTU1Ij5zZWNvbmQgZW5naW5lZXI8L3RleHQ+Cjx0ZXh0IHg9IjIyMCIgeT0iMTIwIiB0ZXh0LWFuY2hvcj0ibWlkZGxlIiBmb250LXNpemU9IjEyIiBmaWxsPSIjNjQ3NDhiIj5ub2RlIGFwcDwvdGV4dD4KPGxpbmUgeDE9IjE0MSIgeTE9IjkyLjAiIHgyPSIxNTkiIHkyPSI5Mi4wIiBzdHJva2U9IiM0NzU1NjkiIHN0cm9rZS13aWR0aD0iMS42IiBtYXJrZXItZW5kPSJ1cmwoI2EpIi8+CjxyZWN0IHg9IjMwMSIgeT0iNDYiIHdpZHRoPSIxMTgiIGhlaWdodD0iOTIiIHJ4PSIxMCIgZmlsbD0iI2VkZTlmZSIgc3Ryb2tlPSIjMzM0MTU1IiBzdHJva2Utd2lkdGg9IjEuMiIvPgo8dGV4dCB4PSIzNjAiIHk9Ijc2IiB0ZXh0LWFuY2hvcj0ibWlkZGxlIiBmb250LXNpemU9IjE1IiBmb250LXdlaWdodD0iNjAwIiBmaWxsPSIjMGYxNzJhIj4zIFNpZ24gc3RhZ2U8L3RleHQ+Cjx0ZXh0IHg9IjM2MCIgeT0iMTAwIiB0ZXh0LWFuY2hvcj0ibWlkZGxlIiBmb250LXNpemU9IjEyIiBmaWxsPSIjMzM0MTU1Ij5zdGFnZSBvd25lcjwvdGV4dD4KPHRleHQgeD0iMzYwIiB5PSIxMjAiIHRleHQtYW5jaG9yPSJtaWRkbGUiIGZvbnQtc2l6ZT0iMTIiIGZpbGw9IiM2NDc0OGIiPmdyb3VwIGFwcDwvdGV4dD4KPGxpbmUgeDE9IjI4MSIgeTE9IjkyLjAiIHgyPSIyOTkiIHkyPSI5Mi4wIiBzdHJva2U9IiM0NzU1NjkiIHN0cm9rZS13aWR0aD0iMS42IiBtYXJrZXItZW5kPSJ1cmwoI2EpIi8+CjxyZWN0IHg9IjQ0MSIgeT0iNDYiIHdpZHRoPSIxMTgiIGhlaWdodD0iOTIiIHJ4PSIxMCIgZmlsbD0iI2VkZTlmZSIgc3Ryb2tlPSIjMzM0MTU1IiBzdHJva2Utd2lkdGg9IjEuMiIvPgo8dGV4dCB4PSI1MDAiIHk9Ijc2IiB0ZXh0LWFuY2hvcj0ibWlkZGxlIiBmb250LXNpemU9IjE1IiBmb250LXdlaWdodD0iNjAwIiBmaWxsPSIjMGYxNzJhIj40IFNlYWw8L3RleHQ+Cjx0ZXh0IHg9IjUwMCIgeT0iMTAwIiB0ZXh0LWFuY2hvcj0ibWlkZGxlIiBmb250LXNpemU9IjEyIiBmaWxsPSIjMzM0MTU1Ij5ncm91cCBsZWFkPC90ZXh0Pgo8dGV4dCB4PSI1MDAiIHk9IjEyMCIgdGV4dC1hbmNob3I9Im1pZGRsZSIgZm9udC1zaXplPSIxMiIgZmlsbD0iIzY0NzQ4YiI+Z3JvdXAgYXBwPC90ZXh0Pgo8bGluZSB4MT0iNDIxIiB5MT0iOTIuMCIgeDI9IjQzOSIgeTI9IjkyLjAiIHN0cm9rZT0iIzQ3NTU2OSIgc3Ryb2tlLXdpZHRoPSIxLjYiIG1hcmtlci1lbmQ9InVybCgjYSkiLz4KPHJlY3QgeD0iNTgxIiB5PSI0NiIgd2lkdGg9IjExOCIgaGVpZ2h0PSI5MiIgcng9IjEwIiBmaWxsPSIjZjFmNWY5IiBzdHJva2U9IiMzMzQxNTUiIHN0cm9rZS13aWR0aD0iMS4yIi8+Cjx0ZXh0IHg9IjY0MCIgeT0iNzYiIHRleHQtYW5jaG9yPSJtaWRkbGUiIGZvbnQtc2l6ZT0iMTUiIGZvbnQtd2VpZ2h0PSI2MDAiIGZpbGw9IiMwZjE3MmEiPjUgQnVpbGQ8L3RleHQ+Cjx0ZXh0IHg9IjY0MCIgeT0iMTAwIiB0ZXh0LWFuY2hvcj0ibWlkZGxlIiBmb250LXNpemU9IjEyIiBmaWxsPSIjMzM0MTU1Ij5kZXZlbG9wZXIgdGVhbTwvdGV4dD4KPHRleHQgeD0iNjQwIiB5PSIxMjAiIHRleHQtYW5jaG9yPSJtaWRkbGUiIGZvbnQtc2l6ZT0iMTIiIGZpbGw9IiM2NDc0OGIiPnJlcG9zaXRvcnk8L3RleHQ+CjxsaW5lIHgxPSI1NjEiIHkxPSI5Mi4wIiB4Mj0iNTc5IiB5Mj0iOTIuMCIgc3Ryb2tlPSIjNDc1NTY5IiBzdHJva2Utd2lkdGg9IjEuNiIgbWFya2VyLWVuZD0idXJsKCNhKSIvPgo8cmVjdCB4PSI3MjEiIHk9IjQ2IiB3aWR0aD0iMTE4IiBoZWlnaHQ9IjkyIiByeD0iMTAiIGZpbGw9IiNmMWY1ZjkiIHN0cm9rZT0iIzMzNDE1NSIgc3Ryb2tlLXdpZHRoPSIxLjIiLz4KPHRleHQgeD0iNzgwIiB5PSI3NiIgdGV4dC1hbmNob3I9Im1pZGRsZSIgZm9udC1zaXplPSIxNSIgZm9udC13ZWlnaHQ9IjYwMCIgZmlsbD0iIzBmMTcyYSI+NiBBY2NlcHQ8L3RleHQ+Cjx0ZXh0IHg9Ijc4MCIgeT0iMTAwIiB0ZXh0LWFuY2hvcj0ibWlkZGxlIiBmb250LXNpemU9IjEyIiBmaWxsPSIjMzM0MTU1Ij5ncm91cCBsZWFkPC90ZXh0Pgo8dGV4dCB4PSI3ODAiIHk9IjEyMCIgdGV4dC1hbmNob3I9Im1pZGRsZSIgZm9udC1zaXplPSIxMiIgZmlsbD0iIzY0NzQ4YiI+dGVzdCBhcHA8L3RleHQ+CjxsaW5lIHgxPSI3MDEiIHkxPSI5Mi4wIiB4Mj0iNzE5IiB5Mj0iOTIuMCIgc3Ryb2tlPSIjNDc1NTY5IiBzdHJva2Utd2lkdGg9IjEuNiIgbWFya2VyLWVuZD0idXJsKCNhKSIvPgo8cmVjdCB4PSI4NjEiIHk9IjQ2IiB3aWR0aD0iMTE4IiBoZWlnaHQ9IjkyIiByeD0iMTAiIGZpbGw9IiNmMWY1ZjkiIHN0cm9rZT0iIzMzNDE1NSIgc3Ryb2tlLXdpZHRoPSIxLjIiLz4KPHRleHQgeD0iOTIwIiB5PSI3NiIgdGV4dC1hbmNob3I9Im1pZGRsZSIgZm9udC1zaXplPSIxNSIgZm9udC13ZWlnaHQ9IjYwMCIgZmlsbD0iIzBmMTcyYSI+NyBSZWxlYXNlPC90ZXh0Pgo8dGV4dCB4PSI5MjAiIHk9IjEwMCIgdGV4dC1hbmNob3I9Im1pZGRsZSIgZm9udC1zaXplPSIxMiIgZmlsbD0iIzMzNDE1NSI+b3duZXI8L3RleHQ+Cjx0ZXh0IHg9IjkyMCIgeT0iMTIwIiB0ZXh0LWFuY2hvcj0ibWlkZGxlIiBmb250LXNpemU9IjEyIiBmaWxsPSIjNjQ3NDhiIj5tYWluPC90ZXh0Pgo8bGluZSB4MT0iODQxIiB5MT0iOTIuMCIgeDI9Ijg1OSIgeTI9IjkyLjAiIHN0cm9rZT0iIzQ3NTU2OSIgc3Ryb2tlLXdpZHRoPSIxLjYiIG1hcmtlci1lbmQ9InVybCgjYSkiLz4KPHBhdGggZD0iTTIyMCwxMzggVjE3MiBIODAgVjE0MiIgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjOTRhM2I4IiBzdHJva2Utd2lkdGg9IjEuNCIgc3Ryb2tlLWRhc2hhcnJheT0iNSA0IiBtYXJrZXItZW5kPSJ1cmwoI2EpIi8+Cjx0ZXh0IHg9IjE1MCIgeT0iMTY2IiB0ZXh0LWFuY2hvcj0ibWlkZGxlIiBmb250LXNpemU9IjEyIiBmaWxsPSIjNDc1NTY5Ij5hbiBlZGl0IHRha2VzIHRoZSBzaWduYXR1cmUgb2ZmPC90ZXh0Pgo8cGF0aCBkPSJNNTAwLDEzOCBWMjA4IEg4MCBWMTQyIiBmaWxsPSJub25lIiBzdHJva2U9IiM5NGEzYjgiIHN0cm9rZS13aWR0aD0iMS40IiBzdHJva2UtZGFzaGFycmF5PSI1IDQiIG1hcmtlci1lbmQ9InVybCgjYSkiLz4KPHRleHQgeD0iMjkwIiB5PSIyMDIiIHRleHQtYW5jaG9yPSJtaWRkbGUiIGZvbnQtc2l6ZT0iMTIiIGZpbGw9IiM0NzU1NjkiPnJlLWlzc3VlIG9wZW5zIGEgc2VhbGVkIG5vZGUgYWdhaW48L3RleHQ+CjxwYXRoIGQ9Ik03ODAsMTM4IFYxNzIgSDUwMCBWMTQyIiBmaWxsPSJub25lIiBzdHJva2U9IiM5NGEzYjgiIHN0cm9rZS13aWR0aD0iMS40IiBzdHJva2UtZGFzaGFycmF5PSI1IDQiIG1hcmtlci1lbmQ9InVybCgjYSkiLz4KPHRleHQgeD0iNjQwIiB5PSIxNjYiIHRleHQtYW5jaG9yPSJtaWRkbGUiIGZvbnQtc2l6ZT0iMTIiIGZpbGw9IiM0NzU1NjkiPm5vdCBhY2NlcHRlZDogYmFjayB3aXRoIHJlYXNvbnM8L3RleHQ+Cjwvc3ZnPgo="
 },
 "pages": [
  {
   "app": "",
   "blocks": [
    [
     "p",
     [
      [
       "b",
       "In one line:"
      ],
      [
       "t",
       " an author writes a node in the node app, a second engineer checks it, the stage owner signs the stage, the group lead seals the group's release, and the developer team turns sealed releases into tested software that the lead accepts before it reaches everyone."
      ]
     ]
    ],
    [
     "img",
     "journey",
     "The journey"
    ],
    [
     "h2",
     [
      [
       "t",
       "Say it simply"
      ]
     ]
    ],
    [
     "p",
     [
      [
       "t",
       "Think of a chapter of a reference book. One person writes a section, a colleague reads it against the sources, the chapter editor signs the chapter, and the editor in chief prints the edition. Nothing reaches the printed book without passing every desk, and every desk leaves its name."
      ]
     ]
    ],
    [
     "p",
     [
      [
       "b",
       "Where the story lies:"
      ],
      [
       "t",
       " a book's section only has to read well. A node also computes: its code is generated from what the author wrote and tested against the answers the author gave from outside the code. So \"checked\" here means the numbers hold, not only the words."
      ]
     ]
    ],
    [
     "h2",
     [
      [
       "t",
       "Now the real thing"
      ]
     ]
    ],
    [
     "table",
     [
      [
       [
        "t",
        "Step"
       ]
      ],
      [
       [
        "t",
        "Who"
       ]
      ],
      [
       [
        "t",
        "Where"
       ]
      ],
      [
       [
        "t",
        "What leaves it"
       ]
      ]
     ],
     [
      [
       [
        [
         "t",
         "1 Write"
        ]
       ],
       [
        [
         "t",
         "the node's author"
        ]
       ],
       [
        [
         "t",
         "node app"
        ]
       ],
       [
        [
         "t",
         "a node marked ready, with no problem left on Review"
        ]
       ]
      ],
      [
       [
        [
         "t",
         "2 Check"
        ]
       ],
       [
        [
         "t",
         "a second engineer (never the author)"
        ]
       ],
       [
        [
         "t",
         "node app, Review"
        ]
       ],
       [
        [
         "t",
         "a \"checked by\" signature over the node's content"
        ]
       ]
      ],
      [
       [
        [
         "t",
         "3 Sign the stage"
        ]
       ],
       [
        [
         "t",
         "the stage's owner"
        ]
       ],
       [
        [
         "t",
         "group app, Assemble"
        ]
       ],
       [
        [
         "t",
         "a stage signature over all its nodes as they are"
        ]
       ]
      ],
      [
       [
        [
         "t",
         "4 Seal"
        ]
       ],
       [
        [
         "t",
         "the group lead"
        ]
       ],
       [
        [
         "t",
         "group app, Release"
        ]
       ],
       [
        [
         "t",
         "a frozen release, "
        ],
        [
         "code",
         "releases/\u003cgroup>-\u003cversion>.tnrel"
        ],
        [
         "t",
         "; every node file sealed"
        ]
       ]
      ],
      [
       [
        [
         "t",
         "5 Build"
        ]
       ],
       [
        [
         "t",
         "the developer team"
        ]
       ],
       [
        [
         "t",
         "the repository"
        ]
       ],
       [
        [
         "t",
         "the group's code generated from its pseudocode, tested against its test vectors, in a test app"
        ]
       ]
      ],
      [
       [
        [
         "t",
         "6 Accept"
        ]
       ],
       [
        [
         "t",
         "the group lead"
        ]
       ],
       [
        [
         "t",
         "the test app"
        ]
       ],
       [
        [
         "t",
         "the group accepted, or sent back with what is wrong"
        ]
       ]
      ],
      [
       [
        [
         "t",
         "7 Release"
        ]
       ],
       [
        [
         "t",
         "the owner"
        ]
       ],
       [
        [
         "code",
         "main"
        ]
       ],
       [
        [
         "t",
         "a release of the software everyone uses, naming each group's release"
        ]
       ]
      ]
     ]
    ],
    [
     "p",
     [
      [
       "t",
       "Every step can be undone by the one before it: an edit takes a signature off, a re-issue opens a sealed node again, and a group that is not accepted goes back with its reasons."
      ]
     ]
    ],
    [
     "p",
     [
      [
       "b",
       "Confirmed or UNCONFIRMED."
      ],
      [
       "t",
       " A node is sealed as confirmed only when steps 1 to 3 hold for it as it is now, the checks find nothing, and, if it computes, a test vector has its answer from outside the code. Every other node is sealed UNCONFIRMED with its reasons, and the software shows it as such. Nothing is hidden: a gap is visible, not missing."
      ]
     ]
    ],
    [
     "h2",
     [
      [
       "t",
       "Where to go next"
      ]
     ]
    ],
    [
     "ul",
     [
      [
       [
        "t",
        "If you write nodes: "
       ],
       [
        "b",
        "Guide for authors"
       ],
       [
        "t",
        "."
       ]
      ],
      [
       [
        "t",
        "If you lead a group or own a stage: "
       ],
       [
        "b",
        "Guide for group leads"
       ],
       [
        "t",
        "."
       ]
      ],
      [
       [
        "t",
        "If you build the software: "
       ],
       [
        "b",
        "Guide for developers"
       ],
       [
        "t",
        "."
       ]
      ],
      [
       [
        "t",
        "If you use the software's results: "
       ],
       [
        "b",
        "Guide for users"
       ],
       [
        "t",
        "."
       ]
      ]
     ]
    ]
   ],
   "file": "00_journey.md",
   "id": "journey",
   "role": "everyone",
   "title": "The journey of a node"
  },
  {
   "app": "node",
   "blocks": [
    [
     "p",
     [
      [
       "b",
       "In one line:"
      ],
      [
       "t",
       " you fill the node your lead issued to you, step by step, in TRI-NETRA Node; when Review shows nothing left to fix you mark it ready, and a second engineer signs it as checked."
      ]
     ]
    ],
    [
     "h2",
     [
      [
       "t",
       "Say it simply"
      ]
     ]
    ],
    [
     "p",
     [
      [
       "t",
       "The node app is a form that checks itself as you type. Each field asks one question, says why it is asked and shows an example. What is still missing is listed on Review, each item with a button that takes you to the field."
      ]
     ]
    ],
    [
     "p",
     [
      [
       "b",
       "Where the story lies:"
      ],
      [
       "t",
       " a form usually only wants its boxes filled. These checks also run your pseudocode on your test vectors and compare units, so a filled form can still have problems: Review is the judge, not the number of filled boxes."
      ]
     ]
    ],
    [
     "h2",
     [
      [
       "t",
       "Your first node"
      ]
     ]
    ],
    [
     "ol",
     [
      [
       [
        "b",
        "Open the app."
       ],
       [
        "t",
        " Open "
       ],
       [
        "code",
        "Apps/TRI-NETRA Node.html"
       ],
       [
        "t",
        " in Chrome or Edge, from the Drive folder on your computer (Drive for desktop). It runs offline; nothing leaves your computer."
       ]
      ],
      [
       [
        "b",
        "Say who you are."
       ],
       [
        "t",
        " Type your name the first time. It goes beside every change and signature."
       ]
      ],
      [
       [
        "b",
        "Open the design folder."
       ],
       [
        "t",
        " Choose "
       ],
       [
        "b",
        "Open design folder"
       ],
       [
        "t",
        " and pick the "
       ],
       [
        "code",
        "Design"
       ],
       [
        "t",
        " folder. The nodes issued to you are listed first."
       ]
      ],
      [
       [
        "b",
        "Open your node."
       ],
       [
        "t",
        " Click it. "
       ],
       [
        "b",
        "Home"
       ],
       [
        "t",
        " shows where it sits (its group, what it reads, who reads it), how far it is filled, and your lead's comments."
       ]
      ],
      [
       [
        "b",
        "Start from the spec."
       ],
       [
        "t",
        " When the spec already says something about this row, Home offers "
       ],
       [
        "b",
        "Start from the spec"
       ],
       [
        "t",
        ". Take it: those become your fields, and you can change any of them."
       ]
      ],
      [
       [
        "b",
        "Go through the steps."
       ],
       [
        "t",
        " Each tab is one step. Fill the fields; leaving a field saves it into the file's history (Undo takes it back)."
       ]
      ],
      [
       [
        "b",
        "Look at Review."
       ],
       [
        "t",
        " Every problem is listed with its rule (for example "
       ],
       [
        "code",
        "X01"
       ],
       [
        "t",
        ") and a "
       ],
       [
        "b",
        "Go there"
       ],
       [
        "t",
        " button. Fix them until the list is empty."
       ]
      ],
      [
       [
        "b",
        "Mark ready."
       ],
       [
        "t",
        " On Review, "
       ],
       [
        "b",
        "Mark ready"
       ],
       [
        "t",
        ". Then "
       ],
       [
        "b",
        "Save"
       ],
       [
        "t",
        "."
       ]
      ],
      [
       [
        "b",
        "Ask a colleague to check it."
       ],
       [
        "t",
        " They open the same node, read it on "
       ],
       [
        "b",
        "Preview"
       ],
       [
        "t",
        ", and choose "
       ],
       [
        "b",
        "Sign as checked"
       ],
       [
        "t",
        ". The app refuses your own name there."
       ]
      ]
     ]
    ],
    [
     "h2",
     [
      [
       "t",
       "Now the real thing"
      ]
     ]
    ],
    [
     "p",
     [
      [
       "b",
       "The kind decides the steps."
      ],
      [
       "t",
       " A declared node states a value with its source; a computed node is a relation from other nodes, with pseudocode and test vectors; a KPI states a requirement and which way it binds; an evidence node states what a test shows. Closures, interfaces and target rows are fixed by the tree: you write only their explanation and feedback. A row the spec has not named yet asks you to choose declared or computed first."
      ]
     ]
    ],
    [
     "p",
     [
      [
       "b",
       "Test vectors are the heart of a computed node."
      ],
      [
       "t",
       " Each one gives inputs, the expected answer, a tolerance and where the answer comes from: a page of a book, an independent derivation, another tool, a physical bound. An answer the code made proves nothing, and a computed node without an outside answer is never sealed as confirmed. "
      ],
      [
       "b",
       "Try it"
      ],
      [
       "t",
       " runs your pseudocode on every vector."
      ]
     ]
    ],
    [
     "p",
     [
      [
       "b",
       "Signatures cover what is written."
      ],
      [
       "t",
       " Marking ready and checking each record a fingerprint of the node's content. Any later edit makes them stale, and the app says so: mark it ready again and ask for the check again."
      ]
     ]
    ],
    [
     "p",
     [
      [
       "b",
       "Sealed means frozen."
      ],
      [
       "t",
       " When your lead seals the group, the node opens read-only and says which release sealed it. Your lead re-issues it when it is to change."
      ]
     ]
    ],
    [
     "p",
     [
      [
       "b",
       "Contracts."
      ],
      [
       "t",
       " When a node you read changes its contract, Home shows "
      ],
      [
       "b",
       "Acknowledge"
      ],
      [
       "t",
       ". When you need a contract changed, ask on Review ("
      ],
      [
       "b",
       "Ask for a contract change"
      ],
      [
       "t",
       "); the owning group's lead decides."
      ]
     ]
    ],
    [
     "h2",
     [
      [
       "t",
       "When something goes wrong"
      ]
     ]
    ],
    [
     "table",
     [
      [
       [
        "t",
        "What you see"
       ]
      ],
      [
       [
        "t",
        "What it means"
       ]
      ],
      [
       [
        "t",
        "What to do"
       ]
      ]
     ],
     [
      [
       [
        [
         "t",
         "Read-only: open for editing by someone"
        ]
       ],
       [
        [
         "t",
         "Someone else has the node open"
        ]
       ],
       [
        [
         "t",
         "Wait, or ask them to close it; the banner names them"
        ]
       ]
      ],
      [
       [
        [
         "t",
         "Read-only: sealed in a release"
        ]
       ],
       [
        [
         "t",
         "Your lead sealed the group"
        ]
       ],
       [
        [
         "t",
         "Ask your lead to re-issue it"
        ]
       ]
      ],
      [
       [
        [
         "t",
         "Unsaved work from before"
        ]
       ],
       [
        [
         "t",
         "The browser or computer stopped before a save"
        ]
       ],
       [
        [
         "b",
         "Restore them"
        ],
        [
         "t",
         ", then Save"
        ]
       ]
      ],
      [
       [
        [
         "t",
         "A conflict copy beside the file"
        ]
       ],
       [
        [
         "t",
         "Drive saw two versions at once"
        ]
       ],
       [
        [
         "t",
         "Open both, keep the right one, tell your lead"
        ]
       ]
      ],
      [
       [
        [
         "t",
         "Signatures stale"
        ]
       ],
       [
        [
         "t",
         "You edited after ready or check"
        ]
       ],
       [
        [
         "t",
         "Mark ready again; ask for the check again"
        ]
       ]
      ]
     ]
    ]
   ],
   "file": "01_author.md",
   "id": "author",
   "role": "author",
   "title": "Guide for authors"
  },
  {
   "app": "group",
   "blocks": [
    [
     "p",
     [
      [
       "b",
       "In one line:"
      ],
      [
       "t",
       " you shape your group in TRI-NETRA Group (its nodes, stages, people and contracts), issue nodes to authors, follow their progress, and seal the group's release when it is ready; stage owners sign their stages before you seal."
      ]
     ]
    ],
    [
     "h2",
     [
      [
       "t",
       "Say it simply"
      ]
     ]
    ],
    [
     "p",
     [
      [
       "t",
       "You are the editor of one chapter. The map shows every section and what reads what. You hand sections to writers, see who is done, and when the chapter is ready you print an edition of it. An edition never changes; the next one gets a new number."
      ]
     ]
    ],
    [
     "p",
     [
      [
       "b",
       "Where the story lies:"
      ],
      [
       "t",
       " a printed edition cannot be corrected. A sealed release cannot either, but any node in it can be re-issued for the next release, and a node file that is lost can be made again from any release."
      ]
     ]
    ],
    [
     "h2",
     [
      [
       "t",
       "Your first week"
      ]
     ]
    ],
    [
     "ol",
     [
      [
       [
        "b",
        "Open the app."
       ],
       [
        "t",
        " Open "
       ],
       [
        "code",
        "Apps/TRI-NETRA Group.html"
       ],
       [
        "t",
        " in Chrome or Edge from the Drive folder on your computer, type your name, choose "
       ],
       [
        "b",
        "Open design folder"
       ],
       [
        "t",
        " and pick "
       ],
       [
        "code",
        "Design"
       ],
       [
        "t",
        "."
       ]
      ],
      [
       [
        "b",
        "Open your group."
       ],
       [
        "t",
        " Click it in the list. The banner says whether every structure rule holds."
       ]
      ],
      [
       [
        "b",
        "Add your people."
       ],
       [
        "t",
        " "
       ],
       [
        "b",
        "People → Add or change a member"
       ],
       [
        "t",
        ": yourself as "
       ],
       [
        "b",
        "lead"
       ],
       [
        "t",
        ", your stage owners, your authors. Names must be typed the same way everyone types them in the apps."
       ]
      ],
      [
       [
        "b",
        "Set the stage owners."
       ],
       [
        "t",
        " "
       ],
       [
        "b",
        "Stages"
       ],
       [
        "t",
        ", click a stage, choose its owner."
       ]
      ],
      [
       [
        "b",
        "Issue nodes."
       ],
       [
        "t",
        " On the "
       ],
       [
        "b",
        "Map"
       ],
       [
        "t",
        ", click a node, "
       ],
       [
        "b",
        "Issue…"
       ],
       [
        "t",
        ", choose the author. Their node app lists it first."
       ]
      ],
      [
       [
        "b",
        "Follow progress."
       ],
       [
        "t",
        " "
       ],
       [
        "b",
        "Progress"
       ],
       [
        "t",
        " shows each node's work (shell, draft, ready, checked), its signatures, its problems and its evidence debt."
       ]
      ],
      [
       [
        "b",
        "Comment."
       ],
       [
        "t",
        " Click a node (Map, Progress or Assemble) and "
       ],
       [
        "b",
        "Comment…"
       ],
       [
        "t",
        ": the author sees it on Home."
       ]
      ]
     ]
    ],
    [
     "h2",
     [
      [
       "t",
       "Now the real thing"
      ]
     ]
    ],
    [
     "p",
     [
      [
       "b",
       "Every change shows its impact first."
      ],
      [
       "t",
       " Each line is a note, a change, or a stop. "
      ],
      [
       "b",
       "Do it"
      ],
      [
       "t",
       " appears only when nothing stops it, and the action changes every file it touches or none."
      ]
     ]
    ],
    [
     "p",
     [
      [
       "b",
       "Another group's file changes only with its agreement."
      ],
      [
       "t",
       " Moving a node into another group, or archiving or merging a node another group reads, needs a change request accepted by that group's lead. The impact check offers to raise it."
      ]
     ]
    ],
    [
     "p",
     [
      [
       "b",
       "Releasing."
      ]
     ]
    ],
    [
     "ol",
     [
      [
       [
        "b",
        "Assemble"
       ],
       [
        "t",
        " lists the checks across your nodes and, for every node, why it is not yet confirmed."
       ]
      ],
      [
       [
        "t",
        "Each "
       ],
       [
        "b",
        "stage owner"
       ],
       [
        "t",
        " signs their stage ("
       ],
       [
        "b",
        "Assemble → Sign…"
       ],
       [
        "t",
        "). A change to any of its nodes takes the signature off."
       ]
      ],
      [
       [
        "t",
        "You "
       ],
       [
        "b",
        "seal"
       ],
       [
        "t",
        " ("
       ],
       [
        "b",
        "Release → Seal 1.0…"
       ],
       [
        "t",
        "). Only the lead can. The impact check says how many nodes go in confirmed and which do not."
       ]
      ]
     ]
    ],
    [
     "p",
     [
      [
       "t",
       "A node is sealed as confirmed only when a second engineer checked it as it is, the checks find nothing, its stage is signed and, if it computes, a test vector has its answer from outside the code. The rest go in UNCONFIRMED, each with why. Sealing writes "
      ],
      [
       "code",
       "releases/\u003cgroup>-\u003cversion>.tnrel"
      ],
      [
       "t",
       ", frozen, and seals every node file."
      ]
     ]
    ],
    [
     "p",
     [
      [
       "b",
       "Accepting the delivery."
      ],
      [
       "t",
       " After you seal, the developer side tests your release and delivers it: your group's code generated from your nodes, its tests run, a test app, and a note, all in "
      ],
      [
       "code",
       "deliveries/"
      ],
      [
       "t",
       ". Open the test app from disk and see every test vector pass in it. Then "
      ],
      [
       "b",
       "Release → Deliveries → Accept…"
      ],
      [
       "t",
       ". Your acceptance names this release and this delivery; a later release needs its own. A group whose lead has not accepted ships visibly UNCONFIRMED, named in the release notes. Groups go through in five waves, the groups yours reads first."
      ]
     ]
    ],
    [
     "p",
     [
      [
       "b",
       "After a release."
      ],
      [
       "t",
       " "
      ],
      [
       "b",
       "Re-issue"
      ],
      [
       "t",
       " opens a sealed node again (as it is, or as any release had it). "
      ],
      [
       "b",
       "Compare"
      ],
      [
       "t",
       " shows what changed between two releases, or since the last one. "
      ],
      [
       "b",
       "Import node forms"
      ],
      [
       "t",
       " takes today's node forms into your node files, keeping what authors typed."
      ]
     ]
    ],
    [
     "h2",
     [
      [
       "t",
       "For a stage owner"
      ]
     ]
    ],
    [
     "p",
     [
      [
       "t",
       "You sign your stage on "
      ],
      [
       "b",
       "Assemble"
      ],
      [
       "t",
       " when its nodes are as they should be. Your signature covers them exactly as they are; any change takes it off, and you sign again. Only you can sign your stage."
      ]
     ]
    ],
    [
     "h2",
     [
      [
       "t",
       "When something goes wrong"
      ]
     ]
    ],
    [
     "table",
     [
      [
       [
        "t",
        "What you see"
       ]
      ],
      [
       [
        "t",
        "What it means"
       ]
      ],
      [
       [
        "t",
        "What to do"
       ]
      ]
     ],
     [
      [
       [
        [
         "t",
         "An action stops: someone has a file open"
        ]
       ],
       [
        [
         "t",
         "An author is editing a node the action touches"
        ]
       ],
       [
        [
         "t",
         "Ask them to close it, then do it again"
        ]
       ]
      ],
      [
       [
        [
         "t",
         "A structure action did not finish"
        ]
       ],
       [
        [
         "t",
         "The computer stopped in the middle"
        ]
       ],
       [
        [
         "b",
         "Finish it"
        ],
        [
         "t",
         " completes it from its record"
        ]
       ]
      ],
      [
       [
        [
         "t",
         "Seal stops: nothing changed"
        ]
       ],
       [
        [
         "t",
         "No node changed since the last release"
        ]
       ],
       [
        [
         "t",
         "Nothing to do"
        ]
       ]
      ],
      [
       [
        [
         "t",
         "Seal stops: a node file cannot be opened"
        ]
       ],
       [
        [
         "t",
         "A file is missing or damaged"
        ]
       ],
       [
        [
         "b",
         "Re-issue"
        ],
        [
         "t",
         " it from a release"
        ]
       ]
      ],
      [
       [
        [
         "t",
         "Fingerprints: problems"
        ]
       ],
       [
        [
         "t",
         "A release file was changed after sealing"
        ]
       ],
       [
        [
         "t",
         "Tell the developer team; do not edit release files"
        ]
       ]
      ]
     ]
    ]
   ],
   "file": "02_lead.md",
   "id": "lead",
   "role": "lead",
   "title": "Guide for group leads"
  },
  {
   "app": "",
   "blocks": [
    [
     "p",
     [
      [
       "b",
       "In one line:"
      ],
      [
       "t",
       " the developer team turns each group's sealed release into tested software: it checks the release, generates every computing row's code from its pseudocode, tests it against the release's own test vectors, and hands the group a test app to accept."
      ]
     ]
    ],
    [
     "h2",
     [
      [
       "t",
       "Say it simply"
      ]
     ]
    ],
    [
     "p",
     [
      [
       "t",
       "The groups write the recipes; you run the kitchen. You never change a recipe yourself: when one is wrong you send it back to its group. What you own is the kitchen, the tools and the checks that prove each dish matches its recipe."
      ]
     ]
    ],
    [
     "p",
     [
      [
       "b",
       "Where the story lies:"
      ],
      [
       "t",
       " a kitchen can taste and adjust. You cannot adjust a node's numbers to make a test pass; an expected value never comes from the code under test."
      ]
     ]
    ],
    [
     "h2",
     [
      [
       "t",
       "Now the real thing"
      ]
     ]
    ],
    [
     "p",
     [
      [
       "b",
       "What arrives."
      ],
      [
       "t",
       " A sealed release file, "
      ],
      [
       "code",
       "releases/\u003cgroup>-\u003cversion>.tnrel"
      ],
      [
       "t",
       ". "
      ],
      [
       "code",
       "python3 tools/release.py check"
      ],
      [
       "t",
       " checks its fingerprints, that its nodes are the group's, that each confirmed node was checked by someone other than its author and, when it computes, has an outside test vector, and that the lead sealed it."
      ]
     ]
    ],
    [
     "p",
     [
      [
       "b",
       "What you do with it."
      ],
      [
       "t",
       " The release is merged into "
      ],
      [
       "code",
       "design.tndb"
      ],
      [
       "t",
       ", every computing row's code is generated from its pseudocode (Rust for the engine, MATLAB for the twin) and tested against the release's test vectors, the C and Rust flight software are held to the pseudocode interpreter, and the group gets a test app to accept."
      ]
     ]
    ],
    [
     "p",
     [
      [
       "b",
       "Where things are."
      ],
      [
       "t",
       " The design files and their schema: "
      ],
      [
       "code",
       "design/schema.toml"
      ],
      [
       "t",
       ", "
      ],
      [
       "code",
       "tools/tndb.py"
      ],
      [
       "t",
       ". The structure rules: "
      ],
      [
       "code",
       "tools/group.py"
      ],
      [
       "t",
       ". Releases: "
      ],
      [
       "code",
       "tools/release.py"
      ],
      [
       "t",
       ". The pseudocode: "
      ],
      [
       "code",
       "docs/PSEUDOCODE_V2.md"
      ],
      [
       "t",
       ", "
      ],
      [
       "code",
       "tools/pcode.py"
      ],
      [
       "t",
       ". Every command: "
      ],
      [
       "code",
       "docs/COMMANDS.md"
      ],
      [
       "t",
       ". Every check in one command: "
      ],
      [
       "code",
       "python3 tools/check_all.py"
      ],
      [
       "t",
       "."
      ]
     ]
    ],
    [
     "p",
     [
      [
       "b",
       "The rules nothing bends."
      ],
      [
       "t",
       " Node content comes only from its group's release. An expected value never comes from the code under test. A computing node without an outside answer is never confirmed. Every check that can fail fails by name."
      ]
     ]
    ],
    [
     "p",
     [
      [
       "t",
       "The developer manual in full is in "
      ],
      [
       "code",
       "spec/manual/developer/"
      ],
      [
       "t",
       "."
      ]
     ]
    ]
   ],
   "file": "03_developer.md",
   "id": "developer",
   "role": "developer",
   "title": "Guide for developers"
  },
  {
   "app": "",
   "blocks": [
    [
     "p",
     [
      [
       "b",
       "In one line:"
      ],
      [
       "t",
       " you use the software by writing one case (your satellite, its orbit and mission, what its ADCS must achieve) and reading the result it gives back; every node behind a result shows whether it was confirmed by its group or is still UNCONFIRMED."
      ]
     ]
    ],
    [
     "h2",
     [
      [
       "t",
       "Say it simply"
      ]
     ]
    ],
    [
     "p",
     [
      [
       "t",
       "You hand in a question (your case) and get back a report (the result). The report names the edition of every chapter it used, and marks anything that was not confirmed."
      ]
     ]
    ],
    [
     "p",
     [
      [
       "b",
       "Where the story lies:"
      ],
      [
       "t",
       " a report from a book is only as good as the book. Here each number also says how far to trust it: a confirmed node was checked by a second engineer against answers from outside the code; an UNCONFIRMED one was not, and the result says so."
      ]
     ]
    ],
    [
     "h2",
     [
      [
       "t",
       "Now the real thing"
      ]
     ]
    ],
    [
     "ul",
     [
      [
       [
        "b",
        "Your case"
       ],
       [
        "t",
        " is the only thing you edit. The software never guesses a number you left blank: it names the key and stops."
       ]
      ],
      [
       [
        "b",
        "The result"
       ],
       [
        "t",
        " is one file holding every number and plot of the run. Opening it runs nothing."
       ]
      ],
      [
       [
        "b",
        "Asking for something different"
       ],
       [
        "t",
        " is a node form sent to the developer team, or a word with the group lead who owns the node."
       ]
      ],
      [
       [
        "b",
        "Which release."
       ],
       [
        "t",
        " The software shows which release of each group it contains; the release notes list every node still UNCONFIRMED."
       ]
      ]
     ]
    ],
    [
     "p",
     [
      [
       "t",
       "The user manual in full is in "
      ],
      [
       "code",
       "spec/manual/user/"
      ],
      [
       "t",
       ", starting with "
      ],
      [
       "i",
       "Start here"
      ],
      [
       "t",
       "."
      ]
     ]
    ]
   ],
   "file": "04_user.md",
   "id": "user",
   "role": "user",
   "title": "Guide for users"
  },
  {
   "app": "",
   "blocks": [
    [
     "p",
     [
      [
       "b",
       "In one line:"
      ],
      [
       "t",
       " the words the apps use, each in one sentence."
      ]
     ]
    ],
    [
     "table",
     [
      [
       [
        "t",
        "Word"
       ]
      ],
      [
       [
        "t",
        "What it means"
       ]
      ]
     ],
     [
      [
       [
        [
         "t",
         "Node"
        ]
       ],
       [
        [
         "t",
         "One row of the design tree: a value, a relation, a requirement, a piece of evidence, a closure or an interface, in its own file"
        ]
       ]
      ],
      [
       [
        [
         "t",
         "Node file"
        ]
       ],
       [
        [
         "code",
         "nodes/\u003cid>.node.tndb"
        ],
        [
         "t",
         ": everything its author writes and signs"
        ]
       ]
      ],
      [
       [
        [
         "t",
         "Group"
        ]
       ],
       [
        [
         "t",
         "One of the 20 parts of the design, led by one lead; its file is "
        ],
        [
         "code",
         "structure/\u003cgroup>.group.tndb"
        ]
       ]
      ],
      [
       [
        [
         "t",
         "Stage"
        ]
       ],
       [
        [
         "t",
         "A part of a group with its own owner, who signs it"
        ]
       ]
      ],
      [
       [
        [
         "t",
         "Lead"
        ]
       ],
       [
        [
         "t",
         "The person who shapes the group, issues its nodes and seals its releases"
        ]
       ]
      ],
      [
       [
        [
         "t",
         "Stage owner"
        ]
       ],
       [
        [
         "t",
         "The person who signs a stage"
        ]
       ]
      ],
      [
       [
        [
         "t",
         "Author"
        ]
       ],
       [
        [
         "t",
         "The person a node is issued to; only they change it, until it is sealed"
        ]
       ]
      ],
      [
       [
        [
         "t",
         "Checker"
        ]
       ],
       [
        [
         "t",
         "A second engineer, never the author, who signs a node as checked"
        ]
       ]
      ],
      [
       [
        [
         "t",
         "Issue"
        ]
       ],
       [
        [
         "t",
         "Give a node to an author"
        ]
       ]
      ],
      [
       [
        [
         "t",
         "Ready"
        ]
       ],
       [
        [
         "t",
         "The author's signature: nothing left to fix"
        ]
       ]
      ],
      [
       [
        [
         "t",
         "Checked"
        ]
       ],
       [
        [
         "t",
         "The checker's signature over the node as it is"
        ]
       ]
      ],
      [
       [
        [
         "t",
         "Stale"
        ]
       ],
       [
        [
         "t",
         "A signature that no longer covers the node, because it changed after"
        ]
       ]
      ],
      [
       [
        [
         "t",
         "Test vector"
        ]
       ],
       [
        [
         "t",
         "Inputs, the expected answer, a tolerance, and where the answer comes from"
        ]
       ]
      ],
      [
       [
        [
         "t",
         "Outside answer"
        ]
       ],
       [
        [
         "t",
         "An expected value from a book, an independent derivation, another tool or a physical bound, never from the code under test"
        ]
       ]
      ],
      [
       [
        [
         "t",
         "Evidence debt"
        ]
       ],
       [
        [
         "t",
         "What a node claims without evidence yet"
        ]
       ]
      ],
      [
       [
        [
         "t",
         "Contract"
        ]
       ],
       [
        [
         "t",
         "An output another group reads, with its unit and version"
        ]
       ]
      ],
      [
       [
        [
         "t",
         "Change request"
        ]
       ],
       [
        [
         "t",
         "A request to another group to change something it owns"
        ]
       ]
      ],
      [
       [
        [
         "t",
         "Impact check"
        ]
       ],
       [
        [
         "t",
         "What an action would change, shown before it is done; a stop blocks it"
        ]
       ]
      ],
      [
       [
        [
         "t",
         "Assemble"
        ]
       ],
       [
        [
         "t",
         "The whole group read and checked across its nodes"
        ]
       ]
      ],
      [
       [
        [
         "t",
         "Seal"
        ]
       ],
       [
        [
         "t",
         "The lead freezes the group as a numbered release"
        ]
       ]
      ],
      [
       [
        [
         "t",
         "Release"
        ]
       ],
       [
        [
         "code",
         "releases/\u003cgroup>-\u003cversion>.tnrel"
        ],
        [
         "t",
         ": the group as sealed, never edited"
        ]
       ]
      ],
      [
       [
        [
         "t",
         "Confirmed"
        ]
       ],
       [
        [
         "t",
         "Sealed with every check passing and signed by a checker and its stage owner"
        ]
       ]
      ],
      [
       [
        [
         "t",
         "UNCONFIRMED"
        ]
       ],
       [
        [
         "t",
         "Sealed with at least one reason not to trust it yet, named in the release"
        ]
       ]
      ],
      [
       [
        [
         "t",
         "Re-issue"
        ]
       ],
       [
        [
         "t",
         "Open a sealed node again, as it is or as a release had it"
        ]
       ]
      ],
      [
       [
        [
         "t",
         "Node form"
        ]
       ],
       [
        [
         "t",
         "Today's request file ("
        ],
        [
         "code",
         "adcs-node-form/1"
        ],
        [
         "t",
         "), which the group app can import"
        ]
       ]
      ],
      [
       [
        [
         "t",
         "Fingerprint"
        ]
       ],
       [
        [
         "t",
         "A SHA-256 hash: if one byte changes, the fingerprint changes"
        ]
       ]
      ]
     ]
    ]
   ],
   "file": "05_glossary.md",
   "id": "glossary",
   "role": "everyone",
   "title": "Glossary"
  },
  {
   "app": "files",
   "blocks": [
    [
     "p",
     [
      [
       "b",
       "In one line:"
      ],
      [
       "t",
       " TRI-NETRA Files opens any one design file, lets you change it with undo, saves it safely, and shows its history; it is the tool for looking inside a file, not for writing nodes or leading a group."
      ]
     ]
    ],
    [
     "h2",
     [
      [
       "t",
       "Say it simply"
      ]
     ]
    ],
    [
     "p",
     [
      [
       "t",
       "It is a careful text editor for design files. It refuses to overwrite a file someone else has open, keeps your unsaved work if the computer stops, and checks every save by reading it back."
      ]
     ]
    ],
    [
     "p",
     [
      [
       "b",
       "Where the story lies:"
      ],
      [
       "t",
       " a text editor lets you type anything. This one only writes what the design files' format allows, and the node app and group app hold their files to more rules than it does. Use those apps for their work."
      ]
     ]
    ],
    [
     "h2",
     [
      [
       "t",
       "Now the real thing"
      ]
     ]
    ],
    [
     "ol",
     [
      [
       [
        "b",
        "Open a folder or a file."
       ],
       [
        "t",
        " "
       ],
       [
        "b",
        "Open folder"
       ],
       [
        "t",
        " lists every design file in it, with who has one open and any conflict copies. "
       ],
       [
        "b",
        "Open a file"
       ],
       [
        "t",
        " opens one."
       ]
      ],
      [
       [
        "b",
        "Change, undo, save."
       ],
       [
        "t",
        " Every change is one step you can undo. "
       ],
       [
        "b",
        "Save"
       ],
       [
        "t",
        " writes the file, reads it back and compares it; a file changed on disk since you opened it is never overwritten: your work goes to a named copy."
       ]
      ],
      [
       [
        "b",
        "History."
       ],
       [
        "t",
        " Every save is a revision: who, when, what. Drive keeps every saved version too."
       ]
      ]
     ]
    ],
    [
     "table",
     [
      [
       [
        "t",
        "What you see"
       ]
      ],
      [
       [
        "t",
        "What it means"
       ]
      ],
      [
       [
        "t",
        "What to do"
       ]
      ]
     ],
     [
      [
       [
        [
         "t",
         "Read-only: open for editing by someone"
        ]
       ],
       [
        [
         "t",
         "Someone else has it open"
        ]
       ],
       [
        [
         "t",
         "Wait, or ask them to close it"
        ]
       ]
      ],
      [
       [
        [
         "t",
         "Unsaved work from before"
        ]
       ],
       [
        [
         "t",
         "The computer stopped before a save"
        ]
       ],
       [
        [
         "b",
         "Restore them"
        ],
        [
         "t",
         ", then Save"
        ]
       ]
      ],
      [
       [
        [
         "t",
         "A newer format"
        ]
       ],
       [
        [
         "t",
         "The file was written by a newer TRI-NETRA"
        ]
       ],
       [
        [
         "t",
         "Use the newer apps"
        ]
       ]
      ]
     ]
    ]
   ],
   "file": "06_files.md",
   "id": "files",
   "role": "everyone",
   "title": "Guide to TRI-NETRA Files"
  },
  {
   "app": "shell",
   "blocks": [
    [
     "p",
     [
      [
       "b",
       "In one line:"
      ],
      [
       "t",
       " one application, installed or opened from the drive as a page, with the same screens for everyone: it opens on My work, names your one next step, checks what you type in plain words, works the design out live as you edit, and never loses a change."
      ]
     ]
    ],
    [
     "h2",
     [
      [
       "t",
       "Say it simply"
      ]
     ]
    ],
    [
     "p",
     [
      [
       "t",
       "It is one building with five rooms. "
      ],
      [
       "i",
       "My work"
      ],
      [
       "t",
       " is the hall where your post waits; "
      ],
      [
       "i",
       "Node"
      ],
      [
       "t",
       " is your desk; "
      ],
      [
       "i",
       "System"
      ],
      [
       "t",
       " is the drawing office for a branch; "
      ],
      [
       "i",
       "Programme"
      ],
      [
       "t",
       " is the board room; "
      ],
      [
       "i",
       "Explore"
      ],
      [
       "t",
       " is the library, where anyone can read and try anything without changing it."
      ]
     ]
    ],
    [
     "p",
     [
      [
       "b",
       "Where the story lies:"
      ],
      [
       "t",
       " a building has one door. This application has two (installed, or a page from the drive), but behind both are the same rooms: what differs is only what each door can run, and the page says so by name."
      ]
     ]
    ],
    [
     "h2",
     [
      [
       "t",
       "The workspaces"
      ]
     ]
    ],
    [
     "table",
     [
      [
       [
        "t",
        "workspace"
       ]
      ],
      [
       [
        "t",
        "what it is for"
       ]
      ],
      [
       [
        "t",
        "what you do there"
       ]
      ]
     ],
     [
      [
       [
        [
         "b",
         "My work"
        ]
       ],
       [
        [
         "t",
         "what needs you now"
        ]
       ],
       [
        [
         "t",
         "open your key; see your one next step first, then your nodes behind and unsigned, the contract requests addressed to you, and your requests for the developer"
        ]
       ]
      ],
      [
       [
        [
         "b",
         "Node"
        ]
       ],
       [
        [
         "t",
         "one node"
        ]
       ],
       [
        [
         "t",
         "read it; when it is yours, write it, bring its data in, save revisions and sign the day's work"
        ]
       ]
      ],
      [
       [
        [
         "b",
         "System"
        ]
       ],
       [
        [
         "t",
         "a branch"
        ]
       ],
       [
        [
         "t",
         "every ADCS budget; a group's frame, mounts and people; contracts; sealing; a customer's case brought in"
        ]
       ]
      ],
      [
       [
        [
         "b",
         "Programme"
        ]
       ],
       [
        [
         "t",
         "the programme"
        ]
       ],
       [
        [
         "t",
         "mission health per case (each KPI closed or not, by analysis or by evidence), per customer, the gates, the risks and beliefs, the organisation, and the decisions; what the drive does not hold yet (cost and price, a case's customer, the gate criteria, the risk register) is named as absent"
        ]
       ]
      ],
      [
       [
        [
         "b",
         "Explore"
        ]
       ],
       [
        [
         "t",
         "today's design or any released one"
        ]
       ],
       [
        [
         "t",
         "see the tree, the health map with trace to cause, runs, campaigns and variations; open a released design (from design/ or design/archive/) and compare any two side by side; it changes nothing"
        ]
       ]
      ]
     ]
    ],
    [
     "h2",
     [
      [
       "t",
       "Installed, or as a page"
      ]
     ]
    ],
    [
     "table",
     [
      [],
      [
       [
        "t",
        "installed"
       ]
      ],
      [
       [
        "t",
        "as a page, with nothing installed"
       ]
      ]
     ],
     [
      [
       [
        [
         "b",
         "fly a case"
        ]
       ],
       [
        [
         "t",
         "the C or the Rust flight software; each run kept in the store, with its figures and report"
        ]
       ],
       [
        [
         "t",
         "the Rust flight software, flown in the browser by the engine the page carries, with the same figures and report; each run kept in this browser and listed again when the page is opened again (save its channels, result or report to keep a copy elsewhere)"
        ]
       ]
      ],
      [
       [
        [
         "b",
         "fly a variation beside its base"
        ]
       ],
       [
        [
         "t",
         "C, Rust, or soft OILS on the emulated flight computer"
        ]
       ],
       [
        [
         "t",
         "the Rust flight software, in the browser; both runs kept in this browser, tagged with the variation"
        ]
       ]
      ],
      [
       [
        [
         "b",
         "campaigns, sweeps of a setting, soft OILS, the flight build"
        ]
       ],
       [
        [
         "t",
         "yes"
        ]
       ],
       [
        [
         "t",
         "no: the page names each and sends you to the installed application"
        ]
       ]
      ],
      [
       [
        [
         "b",
         "the precision orbit"
        ]
       ],
       [
        [
         "t",
         "any epoch: it reads the whole DE440 ephemeris"
        ]
       ],
       [
        [
         "t",
         "1 Dec 2026 to 1 Feb 2028, the part of DE440 the design carries; another epoch is refused by name"
        ]
       ]
      ]
     ]
    ],
    [
     "p",
     [
      [
       "t",
       "A case flown in a page and the same case flown installed give the same verdicts. Their numbers can differ in the last digits, because the browser works out sines, exponentials and the like with a maths library of its own; the rule for such a difference is DR-vv-003 (every verdict the same, every metric within 5 %)."
      ]
     ]
    ],
    [
     "h2",
     [
      [
       "t",
       "A released design, and two side by side"
      ]
     ]
    ],
    [
     "p",
     [
      [
       "t",
       "Explore, "
      ],
      [
       "i",
       "Released and compare"
      ],
      [
       "t",
       ", lists every design the system engineer has released: the latest in "
      ],
      [
       "code",
       "design/"
      ],
      [
       "t",
       ", every earlier one in "
      ],
      [
       "code",
       "design/archive/"
      ],
      [
       "t",
       ", each with who released it and whether its signature holds. "
      ],
      [
       "i",
       "Open in Explore"
      ],
      [
       "t",
       " shows that design in place of today's: its tree, health map, runs and variations, with "
      ],
      [
       "i",
       "Opened from"
      ],
      [
       "t",
       " in the header. To come back, open today's design from the drive again."
      ]
     ]
    ],
    [
     "p",
     [
      [
       "i",
       "Compare"
      ],
      [
       "t",
       " puts any two side by side: the open design, a released one, or a design file you add. It lists what differs: the group releases each holds, the values node by node (with the stated value on each side), the case rows, the closures and verdicts of a case (each design judged as "
      ],
      [
       "i",
       "Health"
      ],
      [
       "t",
       " judges one, on the same run evidence) and, table by table, the rows only one of them holds, as "
      ],
      [
       "code",
       "tndb compare"
      ],
      [
       "t",
       " counts them. Nothing is changed."
      ]
     ]
    ],
    [
     "h2",
     [
      [
       "t",
       "Eight things it does for you"
      ]
     ]
    ],
    [
     "ol",
     [
      [
       [
        "b",
        "It opens on My work."
       ],
       [
        "t",
        " Once your key is open, the first line is "
       ],
       [
        "i",
        "Your next step"
       ],
       [
        "t",
        ", with a button that opens the node."
       ]
      ],
      [
       [
        "b",
        "One next step, named."
       ],
       [
        "t",
        " On the node you write, the line under the toolbar says it: "
       ],
       [
        "i",
        "Fix 3 checks"
       ],
       [
        "t",
        ", "
       ],
       [
        "i",
        "Save revision 5"
       ],
       [
        "t",
        ", "
       ],
       [
        "i",
        "Sign revision 4"
       ],
       [
        "t",
        "."
       ]
      ],
      [
       [
        "b",
        "Checked as you type, in plain words, with the fix."
       ],
       [
        "t",
        " "
       ],
       [
        "i",
        "Inputs and output: Give the answer's unit."
       ],
       [
        "t",
        " A test vector that disagrees says both numbers and their unit, and by how much."
       ]
      ],
      [
       [
        "b",
        "Live."
       ],
       [
        "t",
        " As you edit a node, "
       ],
       [
        "i",
        "Live in today's design"
       ],
       [
        "t",
        " shows its answer and every node and closure it moves, worked out by the health map's own code: a change to its content, and a change to what it reads ("
       ],
       [
        "i",
        "w_n now reads fsw_tune_mtq_wn, not gc_0"
       ],
       [
        "t",
        "), each closure with what it was and what it is now. Nothing is written to the design."
       ]
      ],
      [
       [
        "b",
        "Nothing is lost."
       ],
       [
        "t",
        " Every change is kept in this browser at once, every save is a revision, Undo takes back any change (one brought in from a table too), and a refusal changes nothing."
       ]
      ],
      [
       [
        "b",
        "One application, one vocabulary."
       ],
       [
        "t",
        " The same node page in every workspace; the words of the glossary; people and dates on signatures, not fingerprints."
       ]
      ],
      [
       [
        "b",
        "Examples always."
       ],
       [
        "t",
        " Every field shows an example of what goes in it, and Help opens on the guide for the screen you are on."
       ]
      ],
      [
       [
        "b",
        "It works where you are."
       ],
       [
        "t",
        " Installed, or as a page from the drive, offline. A browser that cannot open folders is told so, with what to do: open a design.tndb instead, or use Chrome or Edge."
       ]
      ]
     ]
    ],
    [
     "h2",
     [
      [
       "t",
       "When something is refused"
      ]
     ]
    ],
    [
     "p",
     [
      [
       "t",
       "A refusal says by name what stopped it and what to do, and changes nothing. Put the named thing right and try again."
      ]
     ]
    ],
    [
     "h2",
     [
      [
       "t",
       "When the code is the problem"
      ]
     ]
    ],
    [
     "p",
     [
      [
       "t",
       "Something the code must do that it cannot yet: a toolbox function, a port type, a picture or a check, a flight target or a rig channel, or a fault in the application, the engine, a translator, the flight software's runtime or the rigs. In "
      ],
      [
       "b",
       "My work"
      ],
      [
       "t",
       ", "
      ],
      [
       "i",
       "Requests for the developer"
      ],
      [
       "t",
       ", choose the node it holds up, say what is needed and give its example: the numbers that go in and what should come out, or the steps that show the fault. A request without its example is not written. It is written into the node's file (no signature is touched), every request on the drive is listed there, and the node's page says what it waits for. The developer builds it in an application release; until then the node stays open, or keeps its estimate."
      ]
     ]
    ],
    [
     "h2",
     [
      [
       "t",
       "When something goes wrong"
      ]
     ]
    ],
    [
     "table",
     [
      [
       [
        "t",
        "what"
       ]
      ],
      [
       [
        "t",
        "what happens, and what you do"
       ]
      ]
     ],
     [
      [
       [
        [
         "t",
         "a released design is wrong"
        ]
       ],
       [
        [
         "t",
         "every earlier one is in "
        ],
        [
         "code",
         "design/archive/"
        ],
        [
         "t",
         ". The system engineer, in "
        ],
        [
         "b",
         "System"
        ],
        [
         "t",
         ", "
        ],
        [
         "i",
         "Release a good design again"
        ],
        [
         "t",
         ", chooses the last good one, gives it a new version and says why; it goes out with its flight images, the wrong one goes to the archive, and NOTES.md says why. Installed only: a page names the flight build it needs"
        ]
       ]
      ],
      [
       [
        [
         "t",
         "a node file was saved by downloading"
        ]
       ],
       [
        [
         "t",
         "the node's page has "
        ],
        [
         "i",
         "Save by downloading"
        ],
        [
         "t",
         ": one file named after the node, in your Downloads folder, with your changes as a revision. Put it in its place, "
        ],
        [
         "code",
         "groups/\u003cgroup>/nodes/"
        ],
        [
         "t",
         ", when the drive is back. Until then the subsystem engineer's "
        ],
        [
         "b",
         "System"
        ],
        [
         "t",
         " view, "
        ],
        [
         "i",
         "Since each signature"
        ],
        [
         "t",
         ", names the node as unchanged since its last signature"
        ]
       ]
      ],
      [
       [
        [
         "t",
         "someone is away"
        ]
       ],
       [
        [
         "t",
         "their deputy (registered as their deputy in the group file) writes and signs their node, in their role; the signature says "
        ],
        [
         "i",
         "deputy of"
        ],
        [
         "t",
         " them, and checks against the registry"
        ]
       ]
      ],
      [
       [
        [
         "t",
         "the drive cannot be reached"
        ]
       ],
       [
        [
         "t",
         "a save says so by name: which drive, and what to do. Your changes are kept in this browser; nothing is lost, only delayed. When the drive is back, save again"
        ]
       ]
      ]
     ]
    ]
   ],
   "file": "07_application.md",
   "id": "application",
   "role": "everyone",
   "title": "The application"
  },
  {
   "app": "shell",
   "blocks": [
    [
     "p",
     [
      [
       "b",
       "In one line:"
      ],
      [
       "t",
       " whatever you already have (a formula, a number with its unit, a range, a table from a spreadsheet, a CSV from your own tool, a datasheet, a customer's case) is taken as it is, checked before it is taken, and taken as one change you can undo."
      ]
     ]
    ],
    [
     "h2",
     [
      [
       "t",
       "Say it simply"
      ]
     ]
    ],
    [
     "p",
     [
      [
       "t",
       "You hand the application what you have, the way you would hand it to a colleague: a page of a book, a number with its unit, a spreadsheet. It reads it, says what it understood, and asks only for what it cannot know, such as the unit of each input."
      ]
     ]
    ],
    [
     "p",
     [
      [
       "b",
       "Where the story lies:"
      ],
      [
       "t",
       " a colleague would guess a missing unit from context. The application never guesses: a number in a unit of another kind, or a table with a column it does not know, is refused by name."
      ]
     ]
    ],
    [
     "h2",
     [
      [
       "t",
       "Where it is"
      ]
     ]
    ],
    [
     "p",
     [
      [
       "t",
       "Open a node that is yours (Node, "
      ],
      [
       "i",
       "Write this node"
      ],
      [
       "t",
       "). Under the steps is "
      ],
      [
       "b",
       "Bring data in"
      ],
      [
       "t",
       ". A customer's case is brought in under "
      ],
      [
       "b",
       "System"
      ],
      [
       "t",
       ", "
      ],
      [
       "i",
       "A customer's case"
      ],
      [
       "t",
       "."
      ]
     ]
    ],
    [
     "h2",
     [
      [
       "t",
       "What you have, and what it becomes"
      ]
     ]
    ],
    [
     "table",
     [
      [
       [
        "t",
        "you have"
       ]
      ],
      [
       [
        "t",
        "you do"
       ]
      ],
      [
       [
        "t",
        "it becomes"
       ]
      ]
     ],
     [
      [
       [
        [
         "t",
         "a formula in a paper, a book or your notes"
        ]
       ],
       [
        [
         "t",
         "type it as written: "
        ],
        [
         "code",
         "y = a * x^2 + b"
        ]
       ],
       [
        [
         "t",
         "the method: its inputs found, each unit asked, the equation drawn, the pseudocode written and checked"
        ]
       ]
      ],
      [
       [
        [
         "t",
         "a single number with a source"
        ]
       ],
       [
        [
         "t",
         "type it with its unit: "
        ],
        [
         "code",
         "550 km; Wertz 1978, p. 41"
        ]
       ],
       [
        [
         "t",
         "the stated value, converted to the node's unit, with its source"
        ]
       ]
      ],
      [
       [
        [
         "t",
         "a number you are unsure of"
        ]
       ],
       [
        [
         "t",
         "type a range or a spread: "
        ],
        [
         "code",
         "2e-13 to 9e-12"
        ],
        [
         "t",
         ", "
        ],
        [
         "code",
         "0.8 ± 10%"
        ]
       ],
       [
        [
         "t",
         "an open value with its range, as the node's bounds"
        ]
       ]
      ],
      [
       [
        [
         "t",
         "a table of figures from a datasheet or a catalogue"
        ]
       ],
       [
        [
         "t",
         "paste it under "
        ],
        [
         "b",
         "A lookup table"
        ],
        [
         "t",
         ": a header row, a units row, one row per item, the key column first (a part's name), with its source and where in it"
        ]
       ],
       [
        [
         "t",
         "a lookup table kept in the node's content, each figure converted to SI with its unit, its source beside it; a figure without its unit, a key given twice or a cell that is not a number is refused by name"
        ]
       ]
      ],
      [
       [
        [
         "t",
         "a worked example in the source"
        ]
       ],
       [
        [
         "t",
         "paste its numbers under headings named as the method's inputs and answer"
        ]
       ],
       [
        [
         "t",
         "test vectors marked as from that source, in SI"
        ]
       ]
      ],
      [
       [
        [
         "t",
         "results from your own MATLAB, Python or spreadsheet"
        ]
       ],
       [
        [
         "t",
         "drop the CSV, choose "
        ],
        [
         "i",
         "results from my own tool"
        ]
       ],
       [
        [
         "t",
         "test vectors marked as from your tool, and the node's results table"
        ]
       ]
      ],
      [
       [
        [
         "t",
         "the script that made them"
        ]
       ],
       [
        [
         "t",
         "drop the file beside the node"
        ]
       ],
       [
        [
         "t",
         "kept in the node's file as the record"
        ]
       ]
      ],
      [
       [
        [
         "t",
         "a PDF, a picture, a datasheet"
        ]
       ],
       [
        [
         "t",
         "drop it beside the node"
        ]
       ],
       [
        [
         "t",
         "the node's source, listed on its page"
        ]
       ]
      ],
      [
       [
        [
         "t",
         "something close to what you need"
        ]
       ],
       [
        [
         "i",
         "Start from it"
        ],
        [
         "t",
         " (a similar node), or "
        ],
        [
         "i",
         "Start the method from its ports"
        ]
       ],
       [
        [
         "t",
         "a copy of its method, ports and explanation in the fields still empty, ready to change"
        ]
       ]
      ],
      [
       [
        [
         "t",
         "a customer's requirements"
        ]
       ],
       [
        [
         "t",
         "the case CSV in the fixed format"
        ]
       ],
       [
        [
         "t",
         "a case in the drive's "
        ],
        [
         "code",
         "cases/"
        ],
        [
         "t",
         " folder, joining today's design when it is next built"
        ]
       ]
      ]
     ]
    ],
    [
     "h2",
     [
      [
       "t",
       "A worked example"
      ]
     ]
    ],
    [
     "p",
     [
      [
       "t",
       "A fit from your notes: type "
      ],
      [
       "code",
       "y = a * x^2 + b"
      ],
      [
       "t",
       ". The application draws it, says it reads a, x and b, and asks each unit: say "
      ],
      [
       "code",
       "N/m^2"
      ],
      [
       "t",
       ", "
      ],
      [
       "code",
       "m"
      ],
      [
       "t",
       " and "
      ],
      [
       "code",
       "N"
      ],
      [
       "t",
       ". With the answer in newtons the units agree, and "
      ],
      [
       "i",
       "Make it the method"
      ],
      [
       "t",
       " writes it. Had the answer been in newton metres, it would say the units do not agree, by a length."
      ]
     ]
    ],
    [
     "p",
     [
      [
       "t",
       "Then paste the book's example, with a units row:"
      ]
     ]
    ],
    [
     "table",
     [
      [
       [
        "t",
        "rho"
       ]
      ],
      [
       [
        "t",
        "v"
       ]
      ],
      [
       [
        "t",
        "Cd"
       ]
      ],
      [
       [
        "t",
        "A"
       ]
      ],
      [
       [
        "t",
        "d"
       ]
      ],
      [
       [
        "t",
        "T"
       ]
      ]
     ],
     [
      [
       [
        [
         "t",
         "kg/m^3"
        ]
       ],
       [
        [
         "t",
         "km/s"
        ]
       ],
       [
        [
         "t",
         "1"
        ]
       ],
       [
        [
         "t",
         "cm^2"
        ]
       ],
       [
        [
         "t",
         "mm"
        ]
       ],
       [
        [
         "t",
         "uN m"
        ]
       ]
      ],
      [
       [
        [
         "t",
         "1e-12"
        ]
       ],
       [
        [
         "t",
         "7.6"
        ]
       ],
       [
        [
         "t",
         "2.2"
        ]
       ],
       [
        [
         "t",
         "300"
        ]
       ],
       [
        [
         "t",
         "50"
        ]
       ],
       [
        [
         "t",
         "0.095304"
        ]
       ]
      ]
     ]
    ],
    [
     "p",
     [
      [
       "t",
       "Give its source and page and a tolerance; each number is converted to SI and the method is tried on it at once: "
      ],
      [
       "i",
       "Test vector v1 expects 9.5304e-8 N m and the method gives 9.5304e-8 N m: it agrees."
      ]
     ]
    ],
    [
     "h2",
     [
      [
       "t",
       "Units, as people write them"
      ]
     ]
    ],
    [
     "p",
     [
      [
       "code",
       "km"
      ],
      [
       "t",
       ", "
      ],
      [
       "code",
       "mN m s"
      ],
      [
       "t",
       ", "
      ],
      [
       "code",
       "mN·m·s"
      ],
      [
       "t",
       ", "
      ],
      [
       "code",
       "A m²"
      ],
      [
       "t",
       ", "
      ],
      [
       "code",
       "deg"
      ],
      [
       "t",
       ", "
      ],
      [
       "code",
       "arcsec"
      ],
      [
       "t",
       ", "
      ],
      [
       "code",
       "kW"
      ],
      [
       "t",
       ", "
      ],
      [
       "code",
       "%"
      ],
      [
       "t",
       ", "
      ],
      [
       "code",
       "d"
      ],
      [
       "t",
       " (days) are all read. A unit of another kind is refused: "
      ],
      [
       "code",
       "550 km"
      ],
      [
       "t",
       " for a node in seconds is "
      ],
      [
       "i",
       "a length, and this node answers in Second (s), a time"
      ],
      [
       "t",
       ". Money, decibels and information are not converted: type them in the node's own unit."
      ]
     ]
    ],
    [
     "h2",
     [
      [
       "t",
       "A customer's case CSV"
      ]
     ]
    ],
    [
     "p",
     [
      [
       "t",
       "The fixed format is "
      ],
      [
       "code",
       "section,key,label,unit,value,lo,hi,level,note"
      ],
      [
       "t",
       ", every key of the design's case format once and in its order. The application names each problem by line and key: a key missing, unknown or given twice; a label or a unit that differs (a value in another unit is refused, never converted); lo without hi; a low end above the high end; a case id that is already taken (a case once written is never rewritten). A blank value is never guessed. An Excel file is read once a reader for it is vetted into the application; until then, save it as CSV."
      ]
     ]
    ]
   ],
   "file": "08_data_in.md",
   "id": "data-in",
   "role": "node engineer",
   "title": "Bringing data in"
  }
 ],
 "tours": {
  "compare": {
   "app": "compare",
   "steps": [
    {
     "target": "rel-designs",
     "text": "The drive's released designs: the latest in design/, every earlier one in design/archive/, each with who released it and whether its signature holds. Open one, and Explore shows it in place of today's design: its tree, health map, runs and variations.",
     "title": "Every released design"
    },
    {
     "target": "rel-open-file",
     "text": "A design-\u003cversion>.tnrel (or any design file) from your computer, opened the same way.",
     "title": "Or a released design's file"
    },
    {
     "target": "cmp-a",
     "text": "Choose the left and the right: the open design, a released one, or a design file you add. Then the case whose closures to compare.",
     "title": "Two designs side by side"
    },
    {
     "target": "cmp-go",
     "text": "The group releases, the values node by node, the case rows, the closures and verdicts (each design judged as Explore, Health judges one) and the rows table by table, as tndb compare counts them. Nothing is changed.",
     "title": "What differs"
    }
   ]
  },
  "data-in": {
   "app": "datain",
   "steps": [
    {
     "target": "node-save",
     "text": "Under the toolbar, the next step for this node: Fix 3 checks, Save revision 5, Sign revision 4. Each check below it says in plain words where it is and what to do.",
     "title": "One next step, named"
    },
    {
     "target": "di-formula",
     "text": "Type it as it is in the paper or your notes: y = a * x^2 + b. Its inputs are found and drawn, each unit is asked, and the method is written and checked; units that do not agree are named.",
     "title": "A formula, as written"
    },
    {
     "target": "di-value",
     "text": "550 km, 30 mN m s, 0.01 deg: converted to the node's unit. Unsure? A range, 2e-13 to 9e-12, or a spread, 0.8 ± 10%. Its source after a ;.",
     "title": "A number with its unit"
    },
    {
     "target": "di-table",
     "text": "Paste the cells of a worked example, or open a CSV of your own results: each row becomes a test vector in SI, marked with where it comes from, and is tried on the method at once.",
     "title": "A table, or a CSV"
    },
    {
     "target": "di-lookup",
     "text": "A table of figures from a datasheet or a catalogue: a header row, a units row, one row per part. Each figure is kept in SI with its unit and its source, in the node's content; a figure without its unit, a key given twice or a cell that is not a number is refused by name.",
     "title": "A lookup table"
    },
    {
     "target": "di-source-file",
     "text": "A PDF, a picture, a datasheet, or the script that made your results: kept in the node's file and listed on its page.",
     "title": "A source beside the node"
    },
    {
     "target": "di-similar",
     "text": "A similar node of today's design: its method, ports and explanation are copied into the fields still empty. Never its value, its belief record or its signatures.",
     "title": "Start from something close"
    },
    {
     "target": "node-live-case",
     "text": "As you edit, the node's answer and every node and closure it moves are worked out in today's design. Nothing is written to the design.",
     "title": "Live in today's design"
    },
    {
     "target": "node-undo",
     "text": "Each thing brought in is one change: Undo takes it back. It is kept in this browser until you save a revision.",
     "title": "Nothing is lost"
    }
   ],
   "with": [
    "work"
   ]
  },
  "files-start": {
   "app": "files",
   "steps": [
    {
     "target": "open-folder",
     "text": "Pick the folder on your computer that holds the design files (with Drive for desktop, your Drive folder is on your computer). Every file in it is listed.",
     "title": "Open the folder"
    },
    {
     "target": "open-file",
     "text": "Open a single design file instead. You change it, undo, save, and see its history.",
     "title": "Or open one file"
    },
    {
     "target": "help",
     "text": "Guides for every role, the glossary, the journey of a node, and this tour again.",
     "title": "Help is always here"
    }
   ]
  },
  "flight": {
   "app": "flight",
   "steps": [
    {
     "target": "flight-target",
     "text": "The C or the Rust flight software, as a host library or as Cortex-M firmware. A target whose compiler is not on this computer is refused by name.",
     "title": "Choose a target"
    },
    {
     "target": "flight-build",
     "text": "Writes the open design's flight software into a scratch folder of the app's store (never the repository's), compiles the target there and makes its checks. Nothing is sealed.",
     "title": "Build to try"
    },
    {
     "target": "flight-seal",
     "text": "The same build, kept: the image, its generated sources and the configuration blob of every scenario, each with its hash, and the checks made on it.",
     "title": "Seal the image"
    },
    {
     "target": "flight-images",
     "text": "Its build id, algorithms hash, files and checks, and who signed it. Choose one to read it, and to sign it with the key you opened in My work; a key the drive does not register is refused by name.",
     "title": "Every sealed image"
    }
   ]
  },
  "group-list": {
   "app": "group",
   "steps": [
    {
     "target": "groups",
     "text": "Every group of the design, with its nodes and the change requests waiting for it. Click yours.",
     "title": "The groups"
    },
    {
     "target": "check-all",
     "text": "Holds every group and node file to the structure rules, and names anything broken.",
     "title": "Check the whole design"
    }
   ]
  },
  "group-open": {
   "app": "group",
   "steps": [
    {
     "target": "tabs",
     "text": "Map: the nodes, their stages and what reads what; click a node to change it or issue it. Every change shows its impact first.",
     "title": "Your group"
    },
    {
     "target": "[data-tab=\"People\"]",
     "text": "Add yourself as lead, your stage owners and authors. Names must be typed as they type them in the apps.",
     "title": "People"
    },
    {
     "target": "[data-tab=\"Progress\"]",
     "text": "Every node's work, signatures, problems and evidence debt, and what changed since the last release.",
     "title": "Progress"
    },
    {
     "target": "[data-tab=\"Assemble\"]",
     "text": "The checks across your nodes, the stage signatures, and why each node is not yet confirmed.",
     "title": "Assemble"
    },
    {
     "target": "[data-tab=\"Release\"]",
     "text": "Seal the group's release (only the lead), compare releases, re-issue a node, import node forms.",
     "title": "Release"
    }
   ]
  },
  "group-start": {
   "app": "group",
   "steps": [
    {
     "target": "open-folder",
     "text": "Pick the Design folder: the one holding structure/ and nodes/. Your name is asked once and written beside every change.",
     "title": "Open the design folder"
    },
    {
     "target": "help",
     "text": "The guide for group leads and stage owners, the glossary, the journey of a node to a release, and this tour again.",
     "title": "Help is always here"
    }
   ]
  },
  "health": {
   "app": "see",
   "steps": [
    {
     "target": "health-case",
     "text": "The health map is worked out for one case at a time: its stated values and the runs that judge it.",
     "title": "Choose a case"
    },
    {
     "target": "health-evidence-file",
     "text": "The design does not hold the runs. The installed application serves them; as a page, open the evidence files. Without them each row that needs a run says so, by name.",
     "title": "The runs that judge it"
    },
    {
     "target": "health-closures",
     "text": "Choose a closure. A blocked one shows the rows it waits for, step by step, down to the cause, each a link to its node page. One that answers shows its range verdict and its tornado.",
     "title": "Walk a closure to its cause"
    },
    {
     "target": "health-filter",
     "text": "The nodes that fail, refuse, are blocked or are tight, worst first, or every node of one health. Each carries the word for its health as well as its colour.",
     "title": "Every node"
    }
   ]
  },
  "mywork": {
   "app": "mywork",
   "steps": [
    {
     "target": "mywork-next-open",
     "text": "My work opens on the one thing that needs you first, named, with a button that opens the node.",
     "title": "Your next step"
    },
    {
     "target": "who-roles",
     "text": "From the group files of the drive: the roles your key is registered for, and where each comes from. A key registered nowhere is told so by name.",
     "title": "Your roles"
    },
    {
     "target": "mywork-behind",
     "text": "The nodes you own that fail, are refused, blocked, open or unproven, worst first. Each has its one next step and a link to the node.",
     "title": "Your nodes that are behind"
    },
    {
     "target": "mywork-unsigned",
     "text": "The nodes you own whose release no person has signed yet, each with the step that signs it.",
     "title": "Your nodes that are unsigned"
    },
    {
     "target": "mywork-contracts",
     "text": "Every contract request addressed to you, from the node files of the drive: a contract a node you write reads has changed (acknowledge it on that node's page), a node engineer asks a change of a contract your group owns (answer it in System), and the changes you asked, with where each stands.",
     "title": "Contract requests"
    },
    {
     "target": "mywork-requests",
     "text": "A node asked to be broken down, in a group you answer for or asked by you.",
     "title": "Requests"
    },
    {
     "target": "dev-kind",
     "text": "When the code must do something it cannot yet (a toolbox function, a port type, a picture or a check, a flight target, or a fault): choose the node it holds up, say what is needed and give its example. It is written into that node's file; the developer builds it in an application release, and until then the node says what it waits for.",
     "title": "A request for the developer"
    },
    {
     "target": "mywork-valve",
     "text": "For the system engineer: each group release sealed after the design released last, which joins the next release of the design when it passes the integration checks.",
     "title": "Releases waiting at your valve"
    },
    {
     "target": "mywork-review",
     "text": "The design released last as each of your roles looks at it: your nodes as you wrote them, your group and its base, the integration record and the flight images.",
     "title": "The released design, reviewed"
    },
    {
     "target": "mywork-decisions",
     "text": "For the programme manager: a released design the programme has not decided on yet.",
     "title": "Decisions due"
    },
    {
     "target": "key-close",
     "text": "Forgets the opened key from memory. Closing the page does the same.",
     "title": "Close your key"
    }
   ],
   "with": [
    "release",
    "recover"
   ]
  },
  "mywork-key": {
   "app": "mywork",
   "steps": [
    {
     "target": "open-key",
     "text": "Who you are here is your key: choose your key file (a .tnkey). It is read on this computer and goes nowhere.",
     "title": "Open your key file"
    },
    {
     "target": "key-passphrase",
     "text": "Type the passphrase you chose when the key was made. A wrong one is refused by name and nothing is opened. The key is held in memory for this session only.",
     "title": "Your passphrase"
    },
    {
     "target": "key-remember",
     "text": "Optional. Only the sealed key file, still locked, is kept in this browser, so next time you skip choosing the file. The passphrase is always asked.",
     "title": "Remember it on this computer"
    }
   ]
  },
  "node-edit": {
   "app": "work",
   "steps": [
    {
     "target": "node-edit-open",
     "text": "Only the node engineer the group file names writes a node. Opening it for writing takes it for you alone: a marker beside the file tells everyone else who holds it, and a second writer is stopped by your name.",
     "title": "Write this node"
    },
    {
     "target": "node-undo",
     "text": "Every change is checked as you type and kept at once in this browser, so a closed page or a crash loses nothing. Undo takes back the last change, and the check it fixed comes back.",
     "title": "Undo and redo"
    },
    {
     "target": "node-save",
     "text": "Writes the node's file in place as a new revision, reads it back and checks it. If the file changed on the drive meanwhile, nothing is overwritten.",
     "title": "Save a revision"
    },
    {
     "target": "contract-ask",
     "text": "When the owner of a node you read changes its contract, the change shows here (and on the node's page before you open it) until you acknowledge it. The group cannot be sealed while one waits; you may also ask for a change of a contract you read.",
     "title": "Contract changes"
    },
    {
     "target": "breakdown-ask",
     "text": "When one node is not enough, say why and into what: the request is saved in the node's file, and its subsystem engineer answers by breaking it down or mounting a new group on it.",
     "title": "Ask for it to be broken down"
    },
    {
     "target": "node-download",
     "text": "When the drive cannot be written, the node can be saved as one file in your Downloads folder, named after it, with your changes as a revision: put it in its place on the drive when the drive is back. If the drive cannot be reached at all, a save says so by name: your changes are kept in this browser, nothing is lost, only delayed.",
     "title": "Save by downloading"
    },
    {
     "target": "node-sign-statement",
     "text": "A sentence that goes into the signature beside your name. When the node's engineer is away, their deputy signs it for them, in their role.",
     "title": "What you sign"
    },
    {
     "target": "node-sign",
     "text": "Signs what is saved with your key, when its checks pass. The signature is in the node's file and is checked against the group's registry; if the node changes afterwards, it says it no longer holds.",
     "title": "Sign the day's work"
    },
    {
     "target": "node-close",
     "text": "Lets go of the node so the next person may write it.",
     "title": "Close the node"
    }
   ],
   "with": [
    "seal",
    "release",
    "recover"
   ]
  },
  "node-list": {
   "app": "node",
   "steps": [
    {
     "target": "mine",
     "text": "The nodes your group lead issued to you. Click one to open it.",
     "title": "Issued to you"
    },
    {
     "target": "search",
     "text": "By its id, its label, its group, or an author's name. You can open any node; only yours are yours to change.",
     "title": "Find any node"
    }
   ]
  },
  "node-open": {
   "app": "node",
   "steps": [
    {
     "target": "steps",
     "text": "Home first: where the node sits, how far it is, your lead's comments. Then one tab per step, each field with its question, why it is asked and an example.",
     "title": "One tab per step"
    },
    {
     "target": "[data-tab^=\"Review\"]",
     "text": "Every problem the checks find, each with a Go there button. When the list is empty, Mark ready. A colleague then signs it as checked; never you.",
     "title": "Review"
    },
    {
     "target": "[data-tab=\"Preview\"]",
     "text": "The node as its readers will see it, answer first. Print it from here.",
     "title": "Preview"
    },
    {
     "target": "save",
     "text": "Leaving a field keeps the change (Undo takes it back); Save writes the file, reads it back and checks it. Unsaved work survives a crash and is offered back.",
     "title": "Save"
    }
   ]
  },
  "node-start": {
   "app": "node",
   "steps": [
    {
     "target": "open-folder",
     "text": "Pick the Design folder: the one holding structure/ and nodes/. The nodes issued to you are listed first. Your name is asked once and written beside every change.",
     "title": "Open the design folder"
    },
    {
     "target": "help",
     "text": "The guide for authors, the glossary, the journey of a node from you to a release, and this tour again.",
     "title": "Help is always here"
    }
   ]
  },
  "programme": {
   "app": "release",
   "steps": [
    {
     "target": "decision-table",
     "text": "Each decision on a released design: its kind, what was decided and why, who signed it, the programme release it is sealed in, and whether it is in force or was taken back.",
     "title": "The programme's decisions"
    },
    {
     "target": "decide-kind",
     "text": "A gate, a risk, a case or KPI, a margin policy, a new case; or take back a decision in force. Each says why.",
     "title": "Decide"
    },
    {
     "target": "decide-apply",
     "text": "Writes the decision as a node of the programme's branch, signed with your key as the programme manager, and seals the branch with it; every file or none. It goes into the next design release through the main valve.",
     "title": "Sign and seal"
    },
    {
     "target": "programme-health",
     "text": "Each case's KPIs, closed or not, with their margins, by analysis and by evidence, worked out on today's design. What the design does not hold yet, such as cost and price, or a case's customer, is named as absent.",
     "title": "Mission health"
    },
    {
     "target": "programme-gates",
     "text": "The gates the programme has decided, on which design. The order lifecycle's criteria are not on the drive yet, and it says so.",
     "title": "Gates"
    },
    {
     "target": "programme-risks",
     "text": "The programme's risk decisions, and the belief each node records: what was believed, and whether a test broke it, held it, or has not been run.",
     "title": "Risks"
    },
    {
     "target": "programme-org",
     "text": "From the group files: each person, their group and role, their deputy, and the nodes they write.",
     "title": "The organisation"
    }
   ],
   "with": [
    "recover"
   ]
  },
  "run": {
   "app": "run",
   "steps": [
    {
     "target": "run-case",
     "text": "Any case of the open design, and any scenario of it. A scenario is what happens in the flight: the mode it starts in, the faults, how long.",
     "title": "Choose a case and a scenario"
    },
    {
     "target": "run-fsw",
     "text": "Both are built from the same pseudocode. The run keeps which one flew and its build, so a result can be traced to the sealed flight image.",
     "title": "C or Rust flight software"
    },
    {
     "target": "run-go",
     "text": "The installed app flies the C or the Rust flight software and keeps the run; a page flies the Rust one in the browser and says by name what it cannot fly. A bad seed or duration is refused by name before anything flies; a flight the engine refuses says why.",
     "title": "Fly it"
    },
    {
     "target": "runs-table",
     "text": "Choose a run to see its metrics, figures and report (open, print or keep), its export, the design it was made on (this one or another) and the flight image it flew.",
     "title": "Every run, and what made it"
    },
    {
     "target": "oils-go",
     "text": "The same flight with the flight software firmware on the emulated flight computer (QEMU). It needs QEMU and the firmware; when one is missing the refusal names it. The run shows its CPU load and its worst-case margin to the deadline.",
     "title": "Soft OILS"
    },
    {
     "target": "sweep-key",
     "text": "Name an engine setting, a first and a last value and how many points: one flight for each, then a table and one metric plotted against the setting. A setting the engine does not read is refused by name before anything flies.",
     "title": "Sweep one setting"
    },
    {
     "target": "campaign-pick",
     "text": "Monte Carlo and edge campaigns of the open design. Fly one (or its first few runs) as a child of the app, watch the runs done, then read each metric's verdict, the failing runs and the per-run metrics. One already in the store is shown, not flown again.",
     "title": "Campaigns"
    }
   ]
  },
  "see": {
   "app": "see",
   "steps": [
    {
     "target": "see-search",
     "text": "Type part of a node's name or key. Every node of the design that has it is listed; choose one to open its page.",
     "title": "Search by name or key"
    },
    {
     "target": "see-group",
     "text": "Choose a group to see its nodes, each under the block it sits under, with its behaviour, owner and the release it comes from.",
     "title": "The tree, group by group"
    },
    {
     "target": "[data-tab=\"Wires\"]",
     "text": "What reads what: every wire from the node that gives a value to the node that reads it.",
     "title": "Wires"
    },
    {
     "target": "[data-tab=\"Closures and loops\"]",
     "text": "Each requirement against the value achieved, and each loop with what it must settle.",
     "title": "Closures and loops"
    },
    {
     "target": "[data-tab=\"Cases\"]",
     "text": "A case the engine flies, line by line, with the node that declares each value.",
     "title": "Cases"
    },
    {
     "target": "[data-tab=\"Groups and releases\"]",
     "text": "Who owns what, the release each group's nodes come from, any release that was refused, and where groups mount on one another.",
     "title": "Groups and releases"
    },
    {
     "target": "[data-tab=\"Health\"]",
     "text": "The health map for a case: every node's health, each closure's range verdict and tornado, and the trace from a closure that does not close to its cause.",
     "title": "Health"
    }
   ]
  },
  "shell-open": {
   "app": "shell",
   "steps": [
    {
     "target": "[data-tab=\"My work\"]",
     "text": "My work, Node, System, Programme and Explore. My work opens first: open your key there and it lists what needs you. Each of the others says which step of the build fills it; the earlier pages still do their work meanwhile.",
     "title": "The workspaces"
    },
    {
     "target": "open-file",
     "text": "Open a different design.tndb at any time; the header names the one that is open.",
     "title": "Open another design"
    }
   ]
  },
  "shell-start": {
   "app": "shell",
   "steps": [
    {
     "target": "open-file",
     "text": "Open a design.tndb: today's design, or a released one. Its groups and nodes are counted at the top.",
     "title": "Open a design database"
    },
    {
     "target": "open-folder",
     "text": "Open the shared drive's folder (the one with groups and cases in it) and the newest built design.tndb in it is read.",
     "title": "Or a drive folder"
    },
    {
     "target": "help",
     "text": "Guides for every role, the glossary, the journey of a node, and this tour again.",
     "title": "Help is always here"
    }
   ]
  },
  "system": {
   "app": "system",
   "steps": [
    {
     "target": "system-case",
     "text": "The budgets are read for one case at a time. Its requirements are the limits; the design loop's choice and its runs are the values.",
     "title": "Choose a case"
    },
    {
     "target": "system-scenario",
     "text": "The pointing budget and the loop margins belong to a scenario. Mass, power, volume, the flight software and the declared loop belong to the case.",
     "title": "Choose a scenario"
    },
    {
     "target": "system-evidence-file",
     "text": "The design does not hold them. The installed application serves them; as a page, open the evidence files. Without them every value says the evidence is not in the opened design, by name.",
     "title": "The runs and budget files"
    },
    {
     "target": "system-lines",
     "text": "Each line gives its value, its limit (or says no limit is stated), the margin, a verdict in words, and its source: the file and the run, with a link to the design node. A number nothing measured is shown as not measured, and why.",
     "title": "Every line says where it comes from"
    }
   ]
  },
  "system-edit": {
   "app": "work",
   "steps": [
    {
     "target": "sys-group",
     "text": "The groups whose frame your key is registered to set: you are their subsystem engineer, or the system engineer. A key that is registered for none is told so by name.",
     "title": "The group"
    },
    {
     "target": "sys-mounts",
     "text": "One per line: the block of today's design it mounts on, what passes through that contract, and its version. Under the form, a list shows what the change does before anything is written; a line marked Stops it must be put right first.",
     "title": "Mounts"
    },
    {
     "target": "sys-apply",
     "text": "Writes the group file with one new revision, or nothing. Today's design is built from sealed releases, so the frame shows in it from the group's next release.",
     "title": "Set the frame"
    },
    {
     "target": "assign-node",
     "text": "Each node has one writer. Giving it writes the group file and the node file together, or neither; a node that already carries a signature is not taken from its signer.",
     "title": "Give a node to an engineer"
    },
    {
     "target": "contract-node",
     "text": "A contract is what a node answers: its unit and its range. Choose the node and its output, state the new unit or range and say what changed and why. Under the form, the version it rises to and every node that reads it are named before anything is written.",
     "title": "Change a contract"
    },
    {
     "target": "contract-apply",
     "text": "Writes the group file, the node and each reader's request together, each with a revision, or none of them (a file someone has open stops it, by name). Each reader's page shows the change until the reader acknowledges it.",
     "title": "Write the contract change"
    },
    {
     "target": "seal-version",
     "text": "MAJOR.MINOR: the application proposes the next after the group's newest release. A release that exists is never replaced.",
     "title": "The version to seal"
    },
    {
     "target": "seal-believed",
     "text": "What the group believed, what it tested and what it now knows: a de-risking record that goes into the seal beside your signature.",
     "title": "The release notes"
    },
    {
     "target": "seal-apply",
     "text": "Writes releases/\u003cgroup>-\u003cversion>.tnrel with every node as its engineer last signed it, signed with your key. It is refused by name while a node is unsigned, behind, waiting for its checker or for a reader's acknowledgement. The installed app then rebuilds today's design with it; the page says it needs the app.",
     "title": "Seal the group"
    },
    {
     "target": "base-changes",
     "text": "The released design the group's work is based on. When a new design is released, what moved under the group is named, each input that changed in meaning for its node engineer, and the base is updated with one revision.",
     "title": "Its base"
    },
    {
     "target": "issue-sheet",
     "text": "The breakdown of the branch: one node a line, its id, name, the node it sits under, what it answers, its node engineer and its method (the last two optional). Each is written as its own file, every one or none; an id taken or a person not registered is refused by name.",
     "title": "Issue nodes"
    },
    {
     "target": "breakdown-sheet",
     "text": "A node asked to be broken down becomes its children: its method is kept as its estimate and its cases are run against them. Whether they reproduce it is shown case by case below. The other answer is a new group mounted on the node.",
     "title": "Break a node down"
    },
    {
     "target": "release-checks",
     "text": "Each check of the release on today's design, with what it found: the seals, the base, every method and its cases, the ranges, the loop, the evidence, the breakdowns, the red marks and the answers. One refused refuses the release whole, by name.",
     "title": "The integration checks"
    },
    {
     "target": "release-apply",
     "text": "The system engineer releases it in the installed application: the signed file with its integration record, the flight images built from it into design/flight/, the release before it archived, NOTES.md and readable/. Every file or none.",
     "title": "Release the design"
    },
    {
     "target": "rerelease-from",
     "text": "When a released design is wrong, every earlier one is in design/archive/: the system engineer chooses the last good one, gives it a new version and says why. It goes out again with its flight images, the wrong one goes to the archive, and NOTES.md says why.",
     "title": "Release a good design again"
    },
    {
     "target": "release-table",
     "text": "Every release of the drive, checked now: who sealed it, when, which version, whether its signature holds through the group's registry, and the notes it carries. Anyone with the drive open sees it.",
     "title": "Who sealed what"
    },
    {
     "target": "sys-unchanged",
     "text": "Each signed node of the group, unchanged since its last signature or changed since. A node you expected to move that reads unchanged may have been saved by downloading: its file is in its engineer's Downloads folder, named.",
     "title": "Since each signature"
    },
    {
     "target": "start-id",
     "text": "A new group's id, name, the group it mounts under and its mount. Starting it writes groups/\u003cid>/ in the drive's layout, with you as its subsystem engineer.",
     "title": "Start a group"
    },
    {
     "target": "start-apply",
     "text": "Writes the new folder and group file, or nothing: if any part fails, no folder is left behind.",
     "title": "Start group"
    }
   ],
   "with": [
    "seal",
    "release",
    "recover"
   ]
  },
  "variation": {
   "app": "variation",
   "steps": [
    {
     "target": "var-id",
     "text": "Name it, choose the case it varies and the scenario to fly it in. It is kept as a case file of its own (.tncase), in your folder; the design is never changed.",
     "title": "A variation of a case"
    },
    {
     "target": "var-key",
     "text": "A row of the case (a value, or its range), a stated node of the design, or a run setting such as a flight software parameter (fsw.\u003cname>). Anything else is refused by name and not taken.",
     "title": "What it changes"
    },
    {
     "target": "var-add",
     "text": "Each change is checked against the open design when it is added. Below: where each change acts, the closures and nodes that move, and every budget line before and after, worked out here against the design as it is.",
     "title": "Its impact on the design"
    },
    {
     "target": "var-save",
     "text": "Saved as \u003cname>.tncase: its base case, the design it was made on and its changes. Open it again to see its impact on a later design.",
     "title": "Keep it"
    },
    {
     "target": "var-lines",
     "text": "Its changes are listed here. Fly it, below: the base and the variation flown the same way, both runs tagged with the variation, and each KPI of the two compared. The installed app flies C, Rust or soft OILS on the emulated flight computer; a page that carries the engine flies the Rust flight software in the browser and keeps both runs there. What cannot fly is refused here by name.",
     "title": "Fly it beside its base"
    }
   ]
  }
 }
};
