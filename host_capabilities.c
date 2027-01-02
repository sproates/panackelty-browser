#include "host_capabilities.h"

#include "vm.h"
#include "host_types.h"
#include "typed_native.h"
#include "digest.h"
#include "gzip_stream.h"
#include "filesystem_stage.h"
#include "failure_report.h"

/* The browser has no native private reporting channel. Refuse it before the VM
 * opens an artifact; ordinary browser execution retains its existing errors. */
int vm_failure_report_descriptor(const char *text) { (void)text; return -1; }
bool vm_failure_report_identity(const unsigned char *bytes, size_t length,
                               unsigned char identity[32])
{ (void)bytes; (void)length; (void)identity; return false; }
bool vm_failure_report_write(int fd, const unsigned char identity[32],
                            const VMFailure *failure)
{ (void)fd; (void)identity; (void)failure; return false; }


#include <errno.h>
#include <string.h>
#include <sys/stat.h>

/* Browser preparation profile: no native POSIX capability dispatcher. */
static const char *browser_errno(int error)
{
    switch (error) {
    case ENOENT:
        return "not_found";
    case EACCES:
    case EPERM:
        return "permission_denied";
    case EEXIST:
        return "already_exists";
    case ENOTDIR:
        return "not_directory";
    case EISDIR:
        return "is_directory";
    case ELOOP:
        return "symlink_loop";
    default:
        return "io_error";
    }
}

Value *host_capability_call(VM *vm, const char *name, Value **arguments)
{
    if (!strcmp(name, "fs_metadata")) {
        if (!arguments[0] || arguments[0]->kind != V_PATH) {
            vm->error = "VM trap: filesystem requires Path";
            return NULL;
        }
        struct stat info;
        const char *path = (const char *)arguments[0]->as.bytes.data;
        if (lstat(path, &info)) {
            int error = errno;
            char *fields[] = {"operation", "code", "native_code"};
            Value *values[] = {value_data(V_STR, (const uint8_t *)name, strlen(name)),
                               value_data(V_STR, (const uint8_t *)browser_errno(error),
                                          strlen(browser_errno(error))),
                               value_size((size_t)error)};
            Value *record = values[0] && values[1] && values[2]
                                ? named_value(V_RECORD, "HostError", fields, values, 3)
                                : NULL;
            Value *result = host_variant("Error", record);
            for (size_t i = 0; i < 3; i++) release(values[i]);
            return result;
        }
        const char *kind = S_ISREG(info.st_mode)   ? "RegularFile"
                           : S_ISDIR(info.st_mode) ? "Directory"
                           : S_ISLNK(info.st_mode) ? "SymbolicLink"
                                                   : "OtherFile";
        char *fields[] = {"kind", "size"};
        Value *values[] = {named_value(V_VARIANT, kind, NULL, NULL, 0),
                           value_size(info.st_size < 0 ? 0 : (size_t)info.st_size)};
        Value *record = values[0] && values[1]
                            ? named_value(V_RECORD, "FileMetadata", fields, values, 2)
                            : NULL;
        for (size_t i = 0; i < 2; i++) release(values[i]);
        return host_variant("Ok", record);
    }
    vm->error = "VM trap: host capability unavailable in browser playground";
    return NULL;
}

/* Match the core's unsupported-platform contract for native-only adapters.
 * No handles can be created in this profile, so cleanup has nothing to release. */
static Value *browser_unsupported(const char *operation)
{
    char *names[] = {"operation", "code", "native_code"};
    Value *fields[] = {
        value_data(V_STR, (const uint8_t *)operation, strlen(operation)),
        value_data(V_STR, (const uint8_t *)"unsupported", 11), value_size(0)
    };
    Value *record = fields[0] && fields[1] && fields[2]
        ? named_value(V_RECORD, "HostError", names, fields, 3) : NULL;
    for (size_t i = 0; i < 3; i++) release(fields[i]);
    return host_variant("Error", record);
}

Value *digest_call(VM *vm, const char *name, Value **arguments)
{
    (void)vm; (void)arguments;
    return browser_unsupported(name);
}
void digest_destroy(VM *vm) { (void)vm; }

Value *gzip_stream_call(VM *vm, const char *name, Value **arguments)
{
    (void)vm; (void)arguments;
    return browser_unsupported(name);
}
void gzip_stream_destroy(VM *vm) { (void)vm; }

Value *filesystem_stage_call(VM *vm, const char *name, Value **arguments)
{
    (void)vm; (void)arguments;
    return browser_unsupported(name);
}
void filesystem_stage_destroy(VM *vm) { (void)vm; }

/* Alpha.16 native-resource entry points remain unavailable in this profile.
 * No resource is created, so owner release and deferred cleanup are no-ops. */
Value *digest_hash_call(VM *vm, const char *name, Value **arguments)
{
    (void)name; (void)arguments;
    vm->error = "VM trap: host capability unavailable in browser playground";
    return NULL;
}
Value *digest_resource_call(VM *vm, const char *name, Value **arguments)
{ return digest_call(vm, name, arguments); }
void digest_owner_release(VMDigests *owner) { (void)owner; }
Value *gzip_resource_call(VM *vm, const char *name, Value **arguments)
{ return gzip_stream_call(vm, name, arguments); }
void gzip_owner_release(VMGzipStreams *owner) { (void)owner; }
Value *filesystem_stage_resource_call(VM *vm, const char *name, Value **arguments)
{ return filesystem_stage_call(vm, name, arguments); }
void filesystem_stage_owner_release(VMStageOwner *owner) { (void)owner; }
void filesystem_stage_destroy_deferred(VM *vm) { (void)vm; }
size_t filesystem_stage_pending_cleanup(void) { return 0; }
void filesystem_stage_drain_cleanup(void) {}

bool host_sleep_start(VM *vm, Value *duration, uint64_t *deadline, Value **result)
{
    (void)duration; (void)deadline;
    *result = NULL;
    vm->error = "VM trap: host capability unavailable in browser playground";
    return false;
}
bool host_sleep_poll(uint64_t deadline, Value **result)
{
    (void)deadline;
    *result = browser_unsupported("host_sleep");
    return true;
}
void host_sleep_wait(uint64_t deadline) { (void)deadline; }

/* Alpha.17 checked resources cannot acquire native handles in this profile. */
VMSchemaHandle *digest_value_contract(const Value *value)
{ (void)value; return NULL; }
VMSchemaHandle *gzip_value_contract(const Value *value)
{ (void)value; return NULL; }
VMSchemaHandle *filesystem_stage_value_contract(const Value *value)
{ (void)value; return NULL; }
Value *digest_resource_checked(VM *vm, const char *name, Value **arguments, VMSchemaHandle *result)
{ (void)result; return digest_call(vm, name, arguments); }
Value *gzip_resource_checked(VM *vm, const char *name, Value **arguments, VMSchemaHandle *result)
{ (void)result; return gzip_stream_call(vm, name, arguments); }
Value *filesystem_stage_resource_checked(VM *vm, const char *name, Value **arguments)
{ return filesystem_stage_call(vm, name, arguments); }
void digest_invalidate(VM *vm, const Value *value) { (void)vm; (void)value; }
void gzip_invalidate(VM *vm, const Value *value) { (void)vm; (void)value; }
void filesystem_stage_discard_created(VM *vm, Value *value) { (void)vm; (void)value; }
void host_temporary_discard(const char *operation, const Value *result)
{ (void)operation; (void)result; }
VMSchemaStatus filesystem_stage_result(VM *vm, VMSchemaHandle *type, const Value *raw, Value **out)
{
    (void)vm;
    if (!out) return SCHEMA_INVALID;
    *out = NULL;
    if (!typed_host_resource_result_type(type, SCHEMA_DIRECTORY_STAGE) ||
        !raw || value_schema(raw) || raw->kind != V_VARIANT ||
        raw->as.named.count != 1 || !strcmp(raw->as.named.name, "Ok")) return SCHEMA_INVALID;
    return typed_host_result(type, raw, out);
}

/* Browser scopes cannot acquire staged filesystem objects. */
void filesystem_stage_destroy_deferred_owned(VM *vm, VMIOOwner *owner)
{ (void)vm; (void)owner; }
