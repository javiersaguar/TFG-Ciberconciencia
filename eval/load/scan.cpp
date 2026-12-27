// Prefiltro de E5.2a para 934 GB de JSONL. La selección definitiva la hace Python.
// Recibe solo líneas completas. Cada terna devuelta es (ordinal local, inicio, fin).
#include <cstdint>
#include <cstring>
#include <immintrin.h>

extern "C" uint64_t scan(const char *data, uint32_t size, uint32_t *out, uint32_t capacity) {
    uint32_t lines = 0, matches = 0, start = 0;
    bool keep = false;
    auto visit = [&](uint32_t i) {
        if (data[i] == '\n') {
            ++lines;
            if (keep) {
                if (matches < capacity) {
                    out[3 * matches] = lines;
                    out[3 * matches + 1] = start;
                    out[3 * matches + 2] = i;
                }
                ++matches;
            }
            start = i + 1;
            keep = false;
        } else if (i >= start + 10 && i + 2 < size && data[i] == 'T' &&
                   data[i+1] == '0' && (data[i+2] == '6' || data[i+2] == '7') &&
                   std::memcmp(data + i - 10, "2022-07-06", 10) == 0) {
            keep = true;
        }
    };
    uint32_t i = 0;
    for (; i + 32 <= size; i += 32) {
        auto bytes = _mm256_loadu_si256(reinterpret_cast<const __m256i *>(data + i));
        auto hits = _mm256_or_si256(_mm256_cmpeq_epi8(bytes, _mm256_set1_epi8('\n')),
                                   _mm256_cmpeq_epi8(bytes, _mm256_set1_epi8('T')));
        uint32_t mask = _mm256_movemask_epi8(hits);
        while (mask) {
            visit(i + __builtin_ctz(mask));
            mask &= mask - 1;
        }
    }
    for (; i < size; ++i) visit(i);
    return (uint64_t(lines) << 32) | matches;
}
