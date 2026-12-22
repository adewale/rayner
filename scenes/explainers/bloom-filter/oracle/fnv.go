// The bloom-filter explainer's hashes, answered by Go's standard library (hash/fnv), for its
// model.test.ts: hashes of seven strings, and each name's three positions at 16 and 32 bits.
// Rayner's model is not run here; the test compares it with this file.
//
//	cd scenes/explainers/bloom-filter && go run oracle/fnv.go > fixtures/fnv.json
package main

import (
	"encoding/json"
	"fmt"
	"hash/fnv"
	"os"
	"runtime"
)

func hash(text string) uint32 {
	h := fnv.New32a()
	h.Write([]byte(text))
	return h.Sum32()
}

func main() {
	hashes := map[string]uint32{}
	for _, s := range []string{"", "a", "foobar", "hello", "cat", "café", "猫"} {
		hashes[s] = hash(s)
	}
	bloom := map[string]map[string]map[string][]uint32{}
	for _, size := range []uint32{16, 32} {
		locations := map[string][]uint32{}
		for _, word := range []string{"cat", "dog", "owl", "word32", "word127", "wolf"} {
			for seed := 0; seed < 3; seed++ {
				locations[word] = append(locations[word], hash(fmt.Sprintf("%d:%s", seed, word))%size)
			}
		}
		bloom[fmt.Sprint(size)] = map[string]map[string][]uint32{"locations": locations}
	}
	out := json.NewEncoder(os.Stdout)
	out.SetIndent("", "  ")
	if err := out.Encode(map[string]any{"go": runtime.Version(), "fnv": hashes, "bloom": bloom}); err != nil {
		panic(err)
	}
}
