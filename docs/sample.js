export const parallelFixture = {
  "resourceSpans": [
    {
      "scopeSpans": [
        {
          "spans": [
            {
              "traceId": "71b87aa1001100c8315df62b6dde8001",
              "spanId": "0000000000000001",
              "name": "invoke_agent itinerary",
              "startTimeUnixNano": "1700000000000000000",
              "endTimeUnixNano": "1700000000700000000",
              "attributes": [
                {
                  "key": "gen_ai.operation.name",
                  "value": {
                    "stringValue": "invoke_agent"
                  }
                }
              ],
              "status": {
                "code": 1
              }
            },
            {
              "traceId": "71b87aa1001100c8315df62b6dde8001",
              "spanId": "0000000000000002",
              "parentSpanId": "0000000000000001",
              "name": "check_seats",
              "startTimeUnixNano": "1700000000100000000",
              "endTimeUnixNano": "1700000000500000000",
              "attributes": [
                {
                  "key": "gen_ai.operation.name",
                  "value": {
                    "stringValue": "execute_tool"
                  }
                }
              ],
              "status": {
                "code": 1
              }
            },
            {
              "traceId": "71b87aa1001100c8315df62b6dde8001",
              "spanId": "0000000000000003",
              "parentSpanId": "0000000000000001",
              "name": "lookup_fare",
              "startTimeUnixNano": "1700000000150000000",
              "endTimeUnixNano": "1700000000350000000",
              "attributes": [
                {
                  "key": "gen_ai.operation.name",
                  "value": {
                    "stringValue": "execute_tool"
                  }
                }
              ],
              "status": {
                "code": 2
              }
            },
            {
              "traceId": "71b87aa1001100c8315df62b6dde8001",
              "spanId": "0000000000000004",
              "parentSpanId": "0000000000000001",
              "name": "chat response",
              "startTimeUnixNano": "1700000000500000000",
              "endTimeUnixNano": "1700000000700000000",
              "attributes": [
                {
                  "key": "gen_ai.operation.name",
                  "value": {
                    "stringValue": "chat"
                  }
                }
              ],
              "status": {
                "code": 1
              }
            }
          ]
        }
      ]
    }
  ]
}
