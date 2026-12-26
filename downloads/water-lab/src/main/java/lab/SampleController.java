package lab;

import java.math.BigDecimal;
import java.util.List;
import org.springframework.web.bind.annotation.*;
import static org.springframework.http.HttpStatus.*;

@RestController
@RequestMapping("/readings")
public class SampleController {
    private final SampleService service;

    public SampleController(SampleService service) {
        this.service = service;
    }

    public record Input(long station, long ts, BigDecimal temp) {}
    public record Change(Integer rev, BigDecimal temp) {}

    @GetMapping
    public List<SampleService.Row> list(@RequestParam long station,
            @RequestParam(defaultValue="10") int limit) {
        return service.list(station, limit);
    }

    @PostMapping
    @ResponseStatus(CREATED)
    public void add(@RequestBody Input body) {
        service.add(body.station(), body.ts(), body.temp());
    }

    @PutMapping("/{id}/temperature")
    @ResponseStatus(NO_CONTENT)
    public void edit(@PathVariable long id, @RequestBody Change body) {
        if (body.rev() == null)
            throw new org.springframework.web.server.ResponseStatusException(BAD_REQUEST);
        service.edit(id, body.rev(), body.temp());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(NO_CONTENT)
    public void remove(@PathVariable long id) {
        service.remove(id);
    }
}
