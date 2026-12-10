#ifndef NODE_API_COMPAT_H_
#define NODE_API_COMPAT_H_

#ifndef NAPI_VERSION
#define NAPI_VERSION 8
#endif

#include <node_api.h>

#include <cmath>
#include <cstdint>
#include <limits>
#include <memory>
#include <string>
#include <type_traits>
#include <vector>

namespace Nan {
namespace imp {

inline thread_local napi_env env = nullptr;

struct ViewInfo {
  void *data = nullptr;
  size_t byteLength = 0;
  size_t byteOffset = 0;
};

inline size_t ElementSize(napi_typedarray_type type) {
  switch (static_cast<int>(type)) {
  case napi_int8_array:
  case napi_uint8_array:
  case napi_uint8_clamped_array:
    return 1;
  case napi_int16_array:
  case napi_uint16_array:
    return 2;
  case napi_int32_array:
  case napi_uint32_array:
  case napi_float32_array:
    return 4;
  case napi_float64_array:
  case napi_bigint64_array:
  case napi_biguint64_array:
    return 8;
  default:
    return 2;
  }
}

inline bool GetViewInfo(napi_value value, ViewInfo *info) {
  if (value == nullptr) {
    return false;
  }
  napi_typedarray_type type;
  size_t length;
  napi_value buffer;
  if (napi_get_typedarray_info(env, value, &type, &length, &info->data, &buffer,
                               &info->byteOffset) == napi_ok) {
    info->byteLength = length * ElementSize(type);
    return true;
  }
  return napi_get_dataview_info(env, value, &info->byteLength, &info->data, &buffer,
                                &info->byteOffset) == napi_ok;
}

inline napi_valuetype TypeOf(napi_value value) {
  napi_valuetype type = napi_undefined;
  if (value != nullptr) {
    napi_typeof(env, value, &type);
  }
  return type;
}

inline double ToDouble(napi_value value) {
  double result = 0;
  if (napi_get_value_double(env, value, &result) == napi_ok) {
    return result;
  }
  napi_value number;
  if (napi_coerce_to_number(env, value, &number) != napi_ok ||
      napi_get_value_double(env, number, &result) != napi_ok) {
    return 0;
  }
  return result;
}

inline int32_t ToInt32(napi_value value) {
  int32_t result = 0;
  if (napi_get_value_int32(env, value, &result) == napi_ok) {
    return result;
  }
  napi_value number;
  if (napi_coerce_to_number(env, value, &number) != napi_ok ||
      napi_get_value_int32(env, number, &result) != napi_ok) {
    return 0;
  }
  return result;
}

inline uint32_t ToUint32(napi_value value) {
  uint32_t result = 0;
  if (napi_get_value_uint32(env, value, &result) == napi_ok) {
    return result;
  }
  napi_value number;
  if (napi_coerce_to_number(env, value, &number) != napi_ok ||
      napi_get_value_uint32(env, number, &result) != napi_ok) {
    return 0;
  }
  return result;
}

inline int64_t ToInt64(napi_value value) {
  double number = ToDouble(value);
  if (std::isnan(number)) {
    return 0;
  }
  if (number >= 9223372036854775808.0) {
    return std::numeric_limits<int64_t>::max();
  }
  if (number <= -9223372036854775808.0) {
    return std::numeric_limits<int64_t>::min();
  }
  return static_cast<int64_t>(number);
}

inline bool ToBool(napi_value value) {
  bool result = false;
  if (napi_get_value_bool(env, value, &result) == napi_ok) {
    return result;
  }
  napi_value boolean;
  if (napi_coerce_to_bool(env, value, &boolean) != napi_ok ||
      napi_get_value_bool(env, boolean, &result) != napi_ok) {
    return false;
  }
  return result;
}

} // namespace imp

template <typename T> class Maybe {
public:
  explicit Maybe(T value) : value_(value) {}
  T ToChecked() const { return value_; }
  T FromJust() const { return value_; }
  T FromMaybe(T) const { return value_; }

private:
  T value_;
};

template <typename T> class MaybeLocal;

} // namespace Nan

namespace Nan {
namespace imp {
bool IsWrapped(napi_value object);
}
} // namespace Nan

namespace v8 {

template <typename T> class Local {
public:
  Local() {}
  Local(const T &inner) : inner_(inner) {}
  template <typename U, typename = std::enable_if_t<std::is_base_of_v<T, U> &&
                                                    !std::is_same_v<T, U>>>
  Local(const Local<U> &other) : inner_(*other) {}

  T *operator->() const { return &inner_; }
  T &operator*() const { return inner_; }

  template <typename U> Local<U> As() const { return Local<U>(U(inner_.value())); }
  template <typename U> static Local<T> Cast(const Local<U> &other) {
    return Local<T>(T(other->value()));
  }

private:
  mutable T inner_;
};

class Context {};

class Isolate {
public:
  static Isolate *GetCurrent() { return nullptr; }
};

class Value {
public:
  Value(napi_value value = nullptr) : value_(value) {}
  napi_value value() const { return value_; }

  bool IsNumber() const { return Nan::imp::TypeOf(value_) == napi_number; }
  bool IsString() const { return Nan::imp::TypeOf(value_) == napi_string; }
  bool IsObject() const {
    napi_valuetype type = Nan::imp::TypeOf(value_);
    return type == napi_object || type == napi_function;
  }
  bool IsNullOrUndefined() const {
    napi_valuetype type = Nan::imp::TypeOf(value_);
    return type == napi_null || type == napi_undefined;
  }
  bool IsTrue() const {
    bool result = false;
    return Nan::imp::TypeOf(value_) == napi_boolean &&
           napi_get_value_bool(Nan::imp::env, value_, &result) == napi_ok && result;
  }
  bool IsInt32Array() const {
    bool isTypedArray = false;
    napi_typedarray_type type;
    return napi_is_typedarray(Nan::imp::env, value_, &isTypedArray) == napi_ok && isTypedArray &&
           napi_get_typedarray_info(Nan::imp::env, value_, &type, nullptr, nullptr, nullptr,
                                    nullptr) == napi_ok &&
           type == napi_int32_array;
  }
  bool IsArrayBufferView() const {
    Nan::imp::ViewInfo info;
    return Nan::imp::GetViewInfo(value_, &info);
  }
  Nan::Maybe<uint32_t> Uint32Value(Local<Context>) const {
    return Nan::Maybe<uint32_t>(Nan::imp::ToUint32(value_));
  }

private:
  napi_value value_;
};

class Number : public Value {
public:
  using Value::Value;
};

class Integer : public Number {
public:
  using Number::Number;
};

class Boolean : public Value {
public:
  using Value::Value;
};

class String : public Value {
public:
  using Value::Value;
};

class Object : public Value {
public:
  using Value::Value;
  int InternalFieldCount() const {
    return Nan::imp::IsWrapped(value()) ? 1 : 0;
  }
};

class Array : public Object {
public:
  using Object::Object;
  uint32_t Length() const {
    uint32_t length = 0;
    napi_get_array_length(Nan::imp::env, value(), &length);
    return length;
  }
};

class BackingStore {
public:
  explicit BackingStore(void *data) : data_(data) {}
  void *Data() const { return data_; }
  const BackingStore *operator->() const { return this; }

private:
  void *data_;
};

class ArrayBuffer {
public:
  explicit ArrayBuffer(void *data = nullptr) : data_(data) {}
  BackingStore GetBackingStore() const { return BackingStore(data_); }
  void *Data() const { return data_; }

private:
  void *data_;
};

class ArrayBufferView : public Object {
public:
  using Object::Object;
  size_t ByteLength() const {
    Nan::imp::ViewInfo info;
    Nan::imp::GetViewInfo(value(), &info);
    return info.byteLength;
  }
  size_t ByteOffset() const {
    Nan::imp::ViewInfo info;
    Nan::imp::GetViewInfo(value(), &info);
    return info.byteOffset;
  }
  Local<ArrayBuffer> Buffer() const {
    Nan::imp::ViewInfo info;
    Nan::imp::GetViewInfo(value(), &info);
    return Local<ArrayBuffer>(ArrayBuffer(
        info.data == nullptr ? nullptr : static_cast<uint8_t *>(info.data) - info.byteOffset));
  }
};

} // namespace v8

namespace Nan {

template <typename T> class MaybeLocal {
public:
  explicit MaybeLocal(v8::Local<T> value) : value_(value) {}
  v8::Local<T> ToLocalChecked() const { return value_; }

private:
  v8::Local<T> value_;
};

class ReturnValue {
public:
  explicit ReturnValue(napi_value *slot) : slot_(slot) {}
  template <typename T> void Set(const v8::Local<T> &value) { *slot_ = value->value(); }
  void Set(int32_t value) { napi_create_int32(imp::env, value, slot_); }
  void SetNull() { napi_get_null(imp::env, slot_); }

private:
  napi_value *slot_;
};

template <typename T> class FunctionCallbackInfo {
public:
  static const size_t kMaxArguments = 16;

  FunctionCallbackInfo(napi_env env, napi_callback_info info) {
    size_t argc = kMaxArguments;
    napi_get_cb_info(env, info, &argc, args_, &this_, &data_);
  }

  v8::Local<T> operator[](size_t i) const {
    if (i < kMaxArguments) {
      return v8::Local<T>(T(args_[i]));
    }
    napi_value undefined;
    napi_get_undefined(imp::env, &undefined);
    return v8::Local<T>(T(undefined));
  }
  v8::Local<v8::Object> This() const { return v8::Local<v8::Object>(v8::Object(this_)); }
  ReturnValue GetReturnValue() const { return ReturnValue(&result_); }

  void *data() const { return data_; }
  napi_value result() const { return result_; }

private:
  napi_value args_[kMaxArguments];
  napi_value this_ = nullptr;
  void *data_ = nullptr;
  mutable napi_value result_ = nullptr;
};

typedef const FunctionCallbackInfo<v8::Value> &NAN_METHOD_ARGS_TYPE;
typedef void (*FunctionCallback)(NAN_METHOD_ARGS_TYPE);

namespace imp {

inline napi_value Invoke(napi_env callEnv, napi_callback_info callInfo) {
  env = callEnv;
  FunctionCallbackInfo<v8::Value> info(callEnv, callInfo);
  reinterpret_cast<FunctionCallback>(info.data())(info);
  return info.result();
}

struct FunctionTemplateState {
  FunctionCallback callback = nullptr;
  napi_value className = nullptr;
  std::vector<napi_property_descriptor> properties;
};

} // namespace imp
} // namespace Nan

namespace v8 {

class ObjectTemplate {
public:
  void SetInternalFieldCount(int) {}
};

class FunctionTemplate {
public:
  FunctionTemplate() : state_(std::make_shared<Nan::imp::FunctionTemplateState>()) {}
  explicit FunctionTemplate(Nan::FunctionCallback callback) : FunctionTemplate() {
    state_->callback = callback;
  }
  ObjectTemplate *InstanceTemplate() { return &instanceTemplate_; }
  void SetClassName(Local<String> name) { state_->className = name->value(); }
  Nan::imp::FunctionTemplateState *state() const { return state_.get(); }

private:
  std::shared_ptr<Nan::imp::FunctionTemplateState> state_;
  ObjectTemplate instanceTemplate_;
};

class Function : public Object {
public:
  using Object::Object;
};

} // namespace v8

namespace Nan {

class HandleScope {};

class Utf8String {
public:
  explicit Utf8String(v8::Local<v8::Value> from) {
    napi_value string = from->value();
    if (string == nullptr) {
      return;
    }
    if (imp::TypeOf(string) != napi_string &&
        napi_coerce_to_string(imp::env, string, &string) != napi_ok) {
      return;
    }
    size_t length = 0;
    if (napi_get_value_string_utf8(imp::env, string, nullptr, 0, &length) != napi_ok) {
      return;
    }
    str_.resize(length);
    napi_get_value_string_utf8(imp::env, string, str_.data(), length + 1, &length);
  }

  int length() const { return static_cast<int>(str_.size()); }
  char *operator*() { return str_.data(); }
  const char *operator*() const { return str_.data(); }

private:
  std::string str_;
};

template <typename T> class TypedArrayContents {
public:
  explicit TypedArrayContents(v8::Local<v8::Value> from) {
    imp::ViewInfo info;
    if (imp::GetViewInfo(from->value(), &info)) {
      length_ = info.byteLength / sizeof(T);
      data_ = static_cast<T *>(info.data);
    }
  }

  size_t length() const { return length_; }
  T *operator*() { return data_; }
  const T *operator*() const { return data_; }

private:
  size_t length_ = 0;
  T *data_ = nullptr;
};

template <typename T> Maybe<T> To(v8::Local<v8::Value> value);
template <> inline Maybe<int32_t> To<int32_t>(v8::Local<v8::Value> value) {
  return Maybe<int32_t>(imp::ToInt32(value->value()));
}
template <> inline Maybe<uint32_t> To<uint32_t>(v8::Local<v8::Value> value) {
  return Maybe<uint32_t>(imp::ToUint32(value->value()));
}
template <> inline Maybe<int64_t> To<int64_t>(v8::Local<v8::Value> value) {
  return Maybe<int64_t>(imp::ToInt64(value->value()));
}
template <> inline Maybe<double> To<double>(v8::Local<v8::Value> value) {
  return Maybe<double>(imp::ToDouble(value->value()));
}
template <> inline Maybe<bool> To<bool>(v8::Local<v8::Value> value) {
  return Maybe<bool>(imp::ToBool(value->value()));
}

namespace imp {

inline MaybeLocal<v8::String> NewString(const char *value, size_t length) {
  napi_value result = nullptr;
  napi_create_string_utf8(env, value, length, &result);
  return MaybeLocal<v8::String>(v8::Local<v8::String>(v8::String(result)));
}

template <typename T> struct Factory;

template <> struct Factory<v8::Number> {
  static v8::Local<v8::Number> New(double value) {
    napi_value result = nullptr;
    napi_create_double(env, value, &result);
    return v8::Local<v8::Number>(v8::Number(result));
  }
};

template <> struct Factory<v8::Integer> {
  static v8::Local<v8::Integer> New(int32_t value) {
    napi_value result = nullptr;
    napi_create_int32(env, value, &result);
    return v8::Local<v8::Integer>(v8::Integer(result));
  }
  static v8::Local<v8::Integer> New(uint32_t value) {
    napi_value result = nullptr;
    napi_create_uint32(env, value, &result);
    return v8::Local<v8::Integer>(v8::Integer(result));
  }
};

template <> struct Factory<v8::Boolean> {
  static v8::Local<v8::Boolean> New(bool value) {
    napi_value result = nullptr;
    napi_get_boolean(env, value, &result);
    return v8::Local<v8::Boolean>(v8::Boolean(result));
  }
};

template <> struct Factory<v8::String> {
  static MaybeLocal<v8::String> New(const char *value) {
    return NewString(value, NAPI_AUTO_LENGTH);
  }
  static MaybeLocal<v8::String> New(const char *value, int length) {
    return NewString(value, length);
  }
  static MaybeLocal<v8::String> New(const std::string &value) {
    return NewString(value.data(), value.size());
  }
};

template <> struct Factory<v8::Array> {
  static v8::Local<v8::Array> New() {
    napi_value result = nullptr;
    napi_create_array(env, &result);
    return v8::Local<v8::Array>(v8::Array(result));
  }
  static v8::Local<v8::Array> New(int length) {
    napi_value result = nullptr;
    napi_create_array_with_length(env, length, &result);
    return v8::Local<v8::Array>(v8::Array(result));
  }
};

template <> struct Factory<v8::Object> {
  static v8::Local<v8::Object> New() {
    napi_value result = nullptr;
    napi_create_object(env, &result);
    return v8::Local<v8::Object>(v8::Object(result));
  }
};

template <> struct Factory<v8::FunctionTemplate> {
  static v8::Local<v8::FunctionTemplate> New(FunctionCallback callback) {
    return v8::Local<v8::FunctionTemplate>(v8::FunctionTemplate(callback));
  }
};

} // namespace imp

template <typename T, typename... Args> auto New(Args &&...args) {
  return imp::Factory<T>::New(std::forward<Args>(args)...);
}

inline v8::Local<v8::Boolean> New(bool value) { return imp::Factory<v8::Boolean>::New(value); }
inline v8::Local<v8::Integer> New(int32_t value) { return imp::Factory<v8::Integer>::New(value); }
inline v8::Local<v8::Integer> New(uint32_t value) {
  return imp::Factory<v8::Integer>::New(value);
}
inline v8::Local<v8::Number> New(double value) { return imp::Factory<v8::Number>::New(value); }
inline MaybeLocal<v8::String> New(const char *value) {
  return imp::NewString(value, NAPI_AUTO_LENGTH);
}
inline MaybeLocal<v8::String> New(const char *value, int length) {
  return imp::NewString(value, length);
}
inline MaybeLocal<v8::String> New(const std::string &value) {
  return imp::NewString(value.data(), value.size());
}

inline v8::Local<v8::Value> Null() {
  napi_value result = nullptr;
  napi_get_null(imp::env, &result);
  return v8::Local<v8::Value>(v8::Value(result));
}
inline v8::Local<v8::Boolean> True() { return imp::Factory<v8::Boolean>::New(true); }
inline v8::Local<v8::Boolean> False() { return imp::Factory<v8::Boolean>::New(false); }

inline v8::Local<v8::Context> GetCurrentContext() { return v8::Local<v8::Context>(); }

inline void ThrowError(const char *message) { napi_throw_error(imp::env, nullptr, message); }
inline void ThrowTypeError(const char *message) {
  napi_throw_type_error(imp::env, nullptr, message);
}
inline void ThrowRangeError(const char *message) {
  napi_throw_range_error(imp::env, nullptr, message);
}

inline Maybe<bool> Set(v8::Local<v8::Object> object, v8::Local<v8::Value> key,
                       v8::Local<v8::Value> value) {
  return Maybe<bool>(napi_set_property(imp::env, object->value(), key->value(),
                                       value->value()) == napi_ok);
}
inline Maybe<bool> Set(v8::Local<v8::Object> object, uint32_t index,
                       v8::Local<v8::Value> value) {
  return Maybe<bool>(napi_set_element(imp::env, object->value(), index, value->value()) ==
                     napi_ok);
}

inline MaybeLocal<v8::Value> Get(v8::Local<v8::Object> object, uint32_t index) {
  napi_value result = nullptr;
  if (napi_get_element(imp::env, object->value(), index, &result) != napi_ok) {
    napi_get_undefined(imp::env, &result);
  }
  return MaybeLocal<v8::Value>(v8::Local<v8::Value>(v8::Value(result)));
}

inline void SetPrototypeTemplate(v8::Local<v8::FunctionTemplate> target, const char *name,
                                 v8::Local<v8::FunctionTemplate> method) {
  target->state()->properties.push_back({name, nullptr, imp::Invoke, nullptr, nullptr, nullptr,
                                         napi_default_jsproperty,
                                         reinterpret_cast<void *>(method->state()->callback)});
}
inline void SetPrototypeTemplate(v8::Local<v8::FunctionTemplate> target, const char *name,
                                 v8::Local<v8::Value> value) {
  target->state()->properties.push_back({name, nullptr, nullptr, nullptr, nullptr,
                                         value->value(), napi_default_jsproperty, nullptr});
}

inline MaybeLocal<v8::Function> GetFunction(v8::Local<v8::FunctionTemplate> target) {
  imp::FunctionTemplateState *state = target->state();
  std::string name;
  if (state->className != nullptr) {
    name = *Utf8String(v8::Local<v8::Value>(v8::Value(state->className)));
  }
  napi_value result = nullptr;
  napi_define_class(imp::env, name.data(), name.size(), imp::Invoke,
                    reinterpret_cast<void *>(state->callback), state->properties.size(),
                    state->properties.data(), &result);
  return MaybeLocal<v8::Function>(v8::Local<v8::Function>(v8::Function(result)));
}

inline void Export(v8::Local<v8::Object> target, const char *name, FunctionCallback callback) {
  napi_value function = nullptr;
  napi_create_function(imp::env, name, NAPI_AUTO_LENGTH, imp::Invoke,
                       reinterpret_cast<void *>(callback), &function);
  napi_set_named_property(imp::env, target->value(), name, function);
}

} // namespace Nan

namespace node {

class ObjectWrap {
public:
  virtual ~ObjectWrap() {}

  template <typename T> static T *Unwrap(v8::Local<v8::Object> object) {
    return static_cast<T *>(Find(object->value()));
  }

  static ObjectWrap *Find(napi_value object) {
    napi_env env = Nan::imp::env;
    Cache &cache = LastUnwrapped();
    if (cache.instance != nullptr) {
      napi_value cached = nullptr;
      bool same = false;
      if (napi_get_reference_value(env, cache.reference, &cached) == napi_ok &&
          cached != nullptr && napi_strict_equals(env, cached, object, &same) == napi_ok &&
          same) {
        return cache.instance;
      }
    }
    void *data = nullptr;
    if (napi_unwrap(env, object, &data) != napi_ok || data == nullptr) {
      return nullptr;
    }
    ObjectWrap *instance = static_cast<ObjectWrap *>(data);
    Forget(env, cache.instance);
    if (napi_create_reference(env, object, 0, &cache.reference) == napi_ok) {
      cache.instance = instance;
    }
    return instance;
  }

protected:
  void Wrap(v8::Local<v8::Object> object) {
    napi_wrap(Nan::imp::env, object->value(), this, Finalize, nullptr, nullptr);
  }

private:
  struct Cache {
    ObjectWrap *instance = nullptr;
    napi_ref reference = nullptr;
  };

  static Cache &LastUnwrapped() {
    static thread_local Cache cache;
    return cache;
  }

  static void Forget(napi_env env, ObjectWrap *instance) {
    Cache &cache = LastUnwrapped();
    if (instance == nullptr || cache.instance != instance) {
      return;
    }
    napi_delete_reference(env, cache.reference);
    cache.instance = nullptr;
    cache.reference = nullptr;
  }

  static void Finalize(napi_env env, void *data, void *) {
    ObjectWrap *instance = static_cast<ObjectWrap *>(data);
    Forget(env, instance);
    delete instance;
  }
};

} // namespace node

inline bool Nan::imp::IsWrapped(napi_value object) {
  return node::ObjectWrap::Find(object) != nullptr;
}

namespace node {

namespace Buffer {

inline char *Data(v8::Local<v8::Value> value) {
  Nan::imp::ViewInfo info;
  Nan::imp::GetViewInfo(value->value(), &info);
  return static_cast<char *>(info.data);
}

} // namespace Buffer

inline void AddEnvironmentCleanupHook(v8::Isolate *, void (*hook)(void *), void *arg) {
  napi_add_env_cleanup_hook(Nan::imp::env, hook, arg);
}

} // namespace node

#define NAN_METHOD(name) void name(Nan::NAN_METHOD_ARGS_TYPE info)

#define NAN_MODULE_INIT(name) void name(v8::Local<v8::Object> target)

#define NAN_MODULE_WORKER_ENABLED(module_name, registration)                                       \
  NAPI_MODULE_INIT() {                                                                             \
    Nan::imp::env = env;                                                                           \
    registration(v8::Local<v8::Object>(v8::Object(exports)));                                      \
    return exports;                                                                                \
  }

#endif
